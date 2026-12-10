import * as cdk from "aws-cdk-lib/core";
import { Construct } from "constructs";
import * as iam from "aws-cdk-lib/aws-iam";

export class CIStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const idpProvider = new iam.OidcProviderNative(this, "GithubOidcProvider", {
      url: "https://token.actions.githubusercontent.com",
      clientIds: ["sts.amazonaws.com"],
    });

    const policy = new iam.PolicyStatement({
      actions: ["sts:AssumeRole"],
      resources: [`arn:aws:iam::${this.account}:role/cdk-hnb659fds-*`],
    });

    const ghDevDeployRole = new iam.Role(this, "GithubDevDeployRole", {
      assumedBy: new iam.OpenIdConnectPrincipal(idpProvider, {
        StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
        StringLike: {
          "token.actions.githubusercontent.com:sub":
            "repo:MBelniak/diamond-hands-portfolio:ref:refs/heads/refactor/aws",
        },
      }),
    });

    ghDevDeployRole.addToPolicy(policy);

    const ghProdDeployRole = new iam.Role(this, "GithubProdDeployRole", {
      assumedBy: new iam.OpenIdConnectPrincipal(idpProvider, {
        StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
        StringLike: {
          "token.actions.githubusercontent.com:sub": "repo:MBelniak/diamond-hands-portfolio:environment:production",
        },
      }),
    });

    ghProdDeployRole.addToPolicy(policy);

    new cdk.CfnOutput(this, "DevRoleARN", {
      value: ghDevDeployRole.roleArn,
    });

    new cdk.CfnOutput(this, "ProdRoleARN", {
      value: ghProdDeployRole.roleArn,
    });
  }
}
