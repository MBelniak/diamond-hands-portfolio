import * as cdk from "aws-cdk-lib/core";
import { Match, Template } from "aws-cdk-lib/assertions";
import * as Infra from "../lib/infra-stack";
import { CIStack } from "../lib/ci-stack";

describe("Infra Stack", () => {
  const app = new cdk.App();
  const stack = new Infra.InfraStack(app, "InfraTest");
  const template = Template.fromStack(stack);

  test("S3 bucket has blocked public access", () => {
    template.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
  });

  test("CloudFront Distribution redirects to https", () => {
    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: { DefaultCacheBehavior: { ViewerProtocolPolicy: "redirect-to-https" } },
    });
  });

  test("CloudFront has exactly one origin access control", () => {
    template.resourceCountIs("AWS::CloudFront::OriginAccessControl", 1);
  });
});

describe("CI stack", () => {
  const app = new cdk.App();
  const stack = new CIStack(app, "CITest");
  const template = Template.fromStack(stack);

  test("Role trusts only GitHub OIDC tokens from this repo", () => {
    template.hasResourceProperties("AWS::IAM::Role", {
      AssumeRolePolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "sts:AssumeRoleWithWebIdentity",
            Condition: {
              StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
              StringLike: { "token.actions.githubusercontent.com:sub": "repo:MBelniak/diamond-hands-portfolio:*" },
            },
          }),
        ]),
      },
    });
  });

  test("IAM Policy allows AllowRole only", () => {
    template.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: "sts:AssumeRole",
            Effect: "Allow",
          }),
        ],
      },
    });
  });
});
