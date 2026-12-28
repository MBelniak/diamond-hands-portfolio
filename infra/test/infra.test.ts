import * as cdk from "aws-cdk-lib/core";
import { Match, Template } from "aws-cdk-lib/assertions";
import * as Infra from "../lib/infra-stack";
import { CIStack } from "../lib/ci-stack";
import * as iam from "aws-cdk-lib/aws-iam";

describe("Infra Stack", () => {
  const app = new cdk.App();
  const stack = new Infra.InfraStack(app, "InfraTest", { stage: "prod" });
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

  test("S3 bucket has Retain deletion policy", () => {
    template.hasResource("AWS::S3::Bucket", {
      DeletionPolicy: "Retain",
    });
  });

  test("CloudFront Distribution redirects to https", () => {
    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: { DefaultCacheBehavior: { ViewerProtocolPolicy: "redirect-to-https" } },
    });
  });

  test("CloudFront has exactly two origin access controls", () => {
    template.resourceCountIs("AWS::CloudFront::OriginAccessControl", 2);
  });
});

describe("CI stack", () => {
  const app = new cdk.App();
  const stack = new CIStack(app, "CITest");
  const template = Template.fromStack(stack);

  const logicalId = (role: iam.Role) => stack.getLogicalId(role.node.defaultChild as iam.CfnRole);

  const trustsSub = (sub: string) => ({
    AssumeRolePolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Action: "sts:AssumeRoleWithWebIdentity",
          Condition: Match.objectLike({ StringLike: { "token.actions.githubusercontent.com:sub": sub } }),
        }),
      ]),
    },
  });

  test("Roles trust only GitHub OIDC tokens", () => {
    const found = template.findResources("AWS::IAM::Role", {
      Properties: {
        AssumeRolePolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Action: "sts:AssumeRoleWithWebIdentity",
              Condition: Match.objectLike({
                StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
              }),
            }),
          ]),
        },
      },
    });

    expect(Object.keys(found)).toContain(logicalId(stack.ghDevRole));
    expect(Object.keys(found)).toContain(logicalId(stack.ghProdRole));
  });

  test("Dev Role trusts only GitHub OIDC tokens from this repo's refactor/aws branch", () => {
    const found = template.findResources("AWS::IAM::Role", {
      Properties: trustsSub("repo:MBelniak/diamond-hands-portfolio:ref:refs/heads/refactor/aws"),
    });

    expect(Object.keys(found)).toEqual([logicalId(stack.ghDevRole)]);
  });

  test("Prod Role trusts only GitHub OIDC tokens from this repo's production environment", () => {
    const found = template.findResources("AWS::IAM::Role", {
      Properties: trustsSub("repo:MBelniak/diamond-hands-portfolio:environment:production"),
    });

    expect(Object.keys(found)).toEqual([logicalId(stack.ghProdRole)]);
  });

  test("IAM Policy allows AllowRole only", () => {
    const found = template.findResources("AWS::IAM::Policy", {
      Properties: {
        PolicyDocument: {
          Statement: [
            Match.objectLike({
              Action: "sts:AssumeRole",
              Effect: "Allow",
            }),
          ],
        },
      },
    });

    expect(Object.keys(found)).toHaveLength(2);
  });
});
