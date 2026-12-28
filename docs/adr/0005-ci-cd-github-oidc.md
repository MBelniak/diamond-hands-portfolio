# 0005. CI/CD: GitHub Actions z OIDC, dev i prod z ręcznym zatwierdzeniem

## Kontekst
- deploy był tylko ręczny z laptopa (cdk deploy),
- klucze IAM w GitHub Secrets są długoterminowe, trzeba je rotować i grozi wyciek,
- repo jest publiczne.

## Decyzja
- GitHub jako IdP, IAM OIDC provider (OidcProviderNative) w osobnym stacku DiamondHands-ci, bo provider jest jeden na konto. Nie ma osobnych kont na dev i prod na aws, więc możemy jednym stackiem ogarnąć dostępy do deploya na prod i dev.
- Dwie role z warunkiem na aud i sub:
  - dev: ref:refs/heads/refactor/aws - push na ten branch automatycznie może zrobić deploy na dev
  - prod: environment:production - zatwierdzanie ręczne.
- Role CI mają tylko sts:AssumeRole na cdk-hnb659fds-*, a resztę robi łańcuch bootstrapu CDK.
- Workflow: testy appki → build → testy CDK (assertions) → deploy dev → smoke → approve → deploy prod → smoke.
Smoke oznacza wejście na SiteUrl wyplute w ostatnich kroku deploya.
- Jeden build (out/ jako artefakt), więc na prod trafia to, co przeszło na dev.
- GitHub Environment production z required reviewers. Ze względu na sub w tokenie zatwierdzenia nie da się pominąć.
- Prod bucket ma removalPolicy RETAIN, a dev removalPolicy DESTROY.
- ARN-y ról trzymamy w zmiennych repozytorium, nie w YAML-u.

## Konsekwencje
- Plusy:
  - w GitHubie nie ma żadnego sekretu AWS,
  - credentiale są ważne godzinę,
  - w CloudTrail widać sub każdego deployu.
- Ograniczenia:
  - obie role przejmują te same role bootstrapu, więc rola dev technicznie może wdrożyć prod,
  - cfn-exec-role ma AdministratorAccess,
  - kontrola dostępu w kodzie CDK nic nie daje, bo kod uruchamia się na runnerze.
- Docelowo (opisane, nie wdrożone):
  - osobne konta dev i prod, bo konto jest najmocniejszą granicą izolacji,
  - ewentualnie osobny qualifier bootstrapu i zawężone --cloudformation-execution-policies,
  - niezmienne ID repo w sub (OIDC customization).
- Granicą bezpieczeństwa jest też lista osób z write access do repo oraz ochrona environmentu.