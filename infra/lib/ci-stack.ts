import * as cdk from "aws-cdk-lib/core";
import { Construct } from "constructs";
import * as iam from "aws-cdk-lib/aws-iam";

export class CIStack extends cdk.Stack {
  public readonly ghDevRole: iam.Role;
  public readonly ghProdRole: iam.Role;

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

    this.ghDevRole = new iam.Role(this, "GithubDevDeployRole", {
      assumedBy: new iam.OpenIdConnectPrincipal(idpProvider, {
        StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
        StringLike: {
          "token.actions.githubusercontent.com:sub":
            "repo:MBelniak/diamond-hands-portfolio:ref:refs/heads/refactor/aws",
        },
      }),
    });

    this.ghDevRole.addToPolicy(policy);

    this.ghProdRole = new iam.Role(this, "GithubProdDeployRole", {
      assumedBy: new iam.OpenIdConnectPrincipal(idpProvider, {
        StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
        StringLike: {
          "token.actions.githubusercontent.com:sub": "repo:MBelniak/diamond-hands-portfolio:environment:production",
        },
      }),
    });

    this.ghProdRole.addToPolicy(policy);

    new cdk.CfnOutput(this, "DevRoleARN", {
      value: this.ghDevRole.roleArn,
    });

    new cdk.CfnOutput(this, "ProdRoleARN", {
      value: this.ghProdRole.roleArn,
    });
  }
}
