# Leituras HQ — App Mobile & PC

Aplicativo multiplataforma (Android, iOS e Desktop PC) construído em **React Native + Expo + Electron**, conectado ao mesmo projeto **Supabase** e ao mesmo **Login Google** da Extensão e do PWA.

## Como executar

Entre na pasta `APP/`:

```bash
cd APP
```

### 1. App Mobile (Android / iOS via Expo Go)
```bash
npm run mobile
```
Escaneie o QR Code com o aplicativo **Expo Go** no celular (ou pressione `a` para emulador Android / `i` para iOS).

### 2. App Desktop PC (Windows/macOS/Linux)
Gere o bundle web e abra o app desktop:
```bash
npm run build:web
npm run pc
```
*(Inicia o app em janela desktop dedicada usando Electron se disponível, ou Microsoft Edge / Chrome em modo app standalone sem barra de abas.)*

### 3. Modo Web no navegador
```bash
npm run web
```

## Configuração do Login Google no Supabase

Para o Login Google funcionar em todas as plataformas, adicione estas **Redirect URLs** em **Authentication -> URL Configuration -> Redirect URLs** no painel do Supabase:

- `http://127.0.0.1:48723/` *(App Desktop PC — janela app)*
- `http://127.0.0.1:48723/auth/callback` *(App Desktop PC — Electron)*
- `http://localhost:8081` *(Modo Web local)*
- `leiturashq://*` *(App Mobile nativo)*
- Opcional (Expo Go): a URL `exp://...` exibida no terminal do `npm run mobile`.
