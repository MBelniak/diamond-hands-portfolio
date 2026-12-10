# 0004. Pozbycie się vercela, output: 'export' w nextjs

- Status: Accepted
- Data: 2026-12-06

## Kontekst

- Aplikacja do tej pory serwowana z Vercela przez serwer next.js. Tak jest na branchu main. Poprzednia decyzja uwzględniała 2 sposoby serwowania aplikacji, ale jednak chcemy na branchu z aws-em utrzymywać tylko 1 sposób 
- Na AWS backend będzie zaimplementowany w Lambda Functions, więc musielibyśmy utrzymywać 2 sposoby serwowania aplikacji.

## Decyzja

- pozbywamy się trybu standalone z naszej aplikacja i nie serwujemy już jej na vercelu z brancha refactor/aws.
 output: 'export': Next generuje statyczne HTML-e w czasie builda.
- usuwamy zależności vercela 
- Usunięty cały kod serwerowy: API routes, middleware, Appwrite, Redis, IoC. Logika zostaje w src/lib dla przyszłych Lambd.
- Auth po stronie klienta (useAuth i redirect) to tylko UX. Dane będzie chronił JWT authorizer w API Gateway, a id użytkownika z tokenu, nie z parametru.
- /assets/[asset] → /assets/details?symbol=, bo tickerów nie ma w czasie builda.
- <SignIn routing="hash" />, czyli jeden statyczny sign-in.html.
- Docker: nginx serwuje out/ (try_files robi to samo co rewrite w CloudFront), compose usunięty.

## Konsekwencje

- aplikacja nie działa dopóki nie zostanie dorobione api
- potrzebny CloudFront functions do przekierowywania adresów na odpowiednie statyczne html-e
- clerk przełączony na @clerk/clerk-react, bo ten nextowy nie jest wspierany przy statycznym buildzie.  ClerkProvider z @clerk/nextjs woła Server Action, a statyczny eksport ich nie obsługuje
- errorResponses: S3 z OAC zwraca 403 dla brakujących plików, więc mapujemy je na 404 ze stroną 404.html,
- merge z main będzie coraz trudniejszy, więc main do cutoveru przyjmuje tylko fixy,
- brak optymalizacji obrazów (images.unoptimized)

