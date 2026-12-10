import * as cdk from "aws-cdk-lib/core";
import { Match, Template } from "aws-cdk-lib/assertions";
import * as Infra from "../lib/infra-stack";
import { CIStack } from "../lib/ci-stack";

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

  test("CloudFront has exactly one origin access control", () => {
    template.resourceCountIs("AWS::CloudFront::OriginAccessControl", 1);
  });
});

describe("CI stack", () => {
  const app = new cdk.App();
  const stack = new CIStack(app, "CITest");
  const template = Template.fromStack(stack);

  test("Role trusts only GitHub OIDC tokens", () => {
    template.hasResourceProperties("AWS::IAM::Role", {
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
    });
  });

  test("Dev Role trusts only GitHub OIDC tokens from this repo's refactor/aws branch", () => {
    template.hasResourceProperties("AWS::IAM::Role", {
      AssumeRolePolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "sts:AssumeRoleWithWebIdentity",
            Condition: Match.objectLike({
              StringEquals: {
                "token.actions.githubusercontent.com:sub":
                  "repo:MBelniak/diamond-hands-portfolio:ref:refs/heads/refactor/aws",
              },
            }),
          }),
        ]),
      },
    });
  });

  test("Prod Role trusts only GitHub OIDC tokens from this repo's production environment", () => {
    template.hasResourceProperties("AWS::IAM::Role", {
      AssumeRolePolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "sts:AssumeRoleWithWebIdentity",
            Condition: Match.objectLike({
              StringEquals: {
                "token.actions.githubusercontent.com:sub":
                  "repo:MBelniak/diamond-hands-portfolio:environment:production",
              },
            }),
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
