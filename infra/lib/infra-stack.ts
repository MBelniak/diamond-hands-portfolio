import * as cdk from "aws-cdk-lib/core";
import { Construct } from "constructs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as scheduler from "aws-cdk-lib/aws-scheduler";
import * as schedulerTargets from "aws-cdk-lib/aws-scheduler-targets";
import * as path from "node:path";
import { Runtime } from "aws-cdk-lib/aws-lambda";
import { TimeZone } from "aws-cdk-lib/core";

interface InfraStackProps extends cdk.StackProps {
  stage: "dev" | "prod";
}

export class InfraStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: InfraStackProps) {
    super(scope, id, props);
    const isProd = props.stage === "prod";

    const rewrite = new cloudfront.Function(this, "RewriteHtml", {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
        function handler(event) {
          var request = event.request;
          var uri = request.uri; 
          if (uri !== "/" && !uri.includes(".")) {
            request.uri = uri + ".html";
          }
          return request;
        }`),
    });

    const siteBucket = new s3.Bucket(this, "SiteBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    const distribution = new cloudfront.Distribution(this, "SiteDistribution", {
      defaultRootObject: "index.html",
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [{ function: rewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 404, responsePagePath: "/404.html" },
        { httpStatus: 404, responseHttpStatus: 404, responsePagePath: "/404.html" },
      ],
    });

    new s3deploy.BucketDeployment(this, "DeploySite", {
      sources: [s3deploy.Source.asset(path.join(__dirname, "../../out"))],
      destinationBucket: siteBucket,
      distribution,
      distributionPaths: ["/*"],
    });

    const marketDataBucket = new s3.Bucket(this, "MarketDataBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    const lambdaFunction = new lambdaNodejs.NodejsFunction(this, "RefreshMarketData", {
      entry: path.join(__dirname, "../lambda/refreshMarketData.ts"),
      runtime: Runtime.NODEJS_26_X,
      timeout: cdk.Duration.minutes(3),
      memorySize: 512,
      environment: {
        BUCKET_NAME: marketDataBucket.bucketName,
      },
    });

    marketDataBucket.grantPut(lambdaFunction);
    distribution.addBehavior("/market/*", origins.S3BucketOrigin.withOriginAccessControl(marketDataBucket), {
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
    });

    new scheduler.Schedule(this, "RefreshMarketDataSchedule", {
      schedule: scheduler.ScheduleExpression.cron({
        timeZone: TimeZone.AMERICA_NEW_YORK,
        hour: "12,16",
        minute: "15",
        weekDay: "MON-FRI",
      }),
      target: new schedulerTargets.LambdaInvoke(lambdaFunction),
    });

    new cdk.CfnOutput(this, "SiteUrl", {
      value: `https://${distribution.distributionDomainName}`,
    });
    new cdk.CfnOutput(this, "SiteBucketName", { value: siteBucket.bucketName });
    new cdk.CfnOutput(this, "DistributionId", { value: distribution.distributionId });
    new cdk.CfnOutput(this, "LambdaFunctionName", { value: lambdaFunction.functionName });
  }
}
