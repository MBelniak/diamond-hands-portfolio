# 0003. CDK i serwowanie statycznych plików z S3 bucket

- Status: Accepted
- Data: 2026-12-06

## Kontekst

- Aplikacja do tej pory serwowana z Vercela przez serwer next.js
- Celem jest deployment na AWS - S3 + cloudfront, konfiguracja za pomocą IaC, obsługa cache, cdn

## Decyzja

- CDK TypeScript w infra/ (jako osobny projekt) - silne typowanie, autocomplete,
- jeden stack na środowisko - na razie tylko dev, w przyszłości także prod
- prywatny bucket z OAC zamiast publicznego - lepsza kontrola dostępu (ochrona przed denial of wallet, pozwalamy na czytanie z bucketu wyłącznie cloudfrontowi z naszej dystrybucji), dobijamy się przez CloudFront, który wymusza https, daje nam caching i w przyszłości także WAF, limiting itp.
- domyślna domena cloudfront.net - na razie to tylko dev, custom domena pojawi się w kolejnych krokach, w ramach nauki DNS, bo wymaga certyfikatu ACM w us-east-1 (poza zasięgiem naszego stacka w eu-north-1) i strefy DNS - przy cutoverze.
- BucketDeployment tymczasowo, docelowo s3 sync w CI
- DESTROY/autoDeleteObjects tylko dla dev. Fajnie wszystko czyścić na testowym środowisku.

## Odrzucone opcje

- Amplify Hosting: mniej nauki, bo całą infrastrukturę chowa za abstrakcją.

## Konsekwencje

- custom resources (dodatkowe Lambdy i role) - po to żeby wypełnić bucket zbudowanymi plikami (na razie placeholder, bo jeszcze nie skonfigurowaliśmy next.js-a pod output: 'export'),
- pułapka ze zmianą id constructu - trzeba uważać, bo zmiana nazwy constructa albo stacka spowoduje usunięcie starego zasobu. Na prodzie  RemovalPolicy.RETAIN i zawsze cdk diff przed deployem
- invalidation po każdym deployu - żeby odświeżyć cache w edgu
