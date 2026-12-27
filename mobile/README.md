# Fhub mobile (Capacitor)

Shell Android que abre `https://fhub.app.br` na WebView. O login continua nos cookies `HttpOnly` do próprio site.

`appId` provisório: `br.app.fhub.mobile`. Validar este identificador antes de qualquer publicação na loja.

## Comandos

```powershell
cd mobile
npm install
npm run cap:sync
npm run apk:debug
```

O APK debug sai em `android/app/build/outputs/apk/debug/app-debug.apk`.

`CAPACITOR_SERVER_URL` só troca o endereço quando começa com `https://`. O padrão continua `https://fhub.app.br`.

Não gere keystore dentro deste repositório. A assinatura de release fica fora do Git.
