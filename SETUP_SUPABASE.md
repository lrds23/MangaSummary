# Como configurar o Supabase + Login Google

Siga estes passos (leva cerca de 5 minutos, 100% gratuito):

## 1. Criar o projeto no Supabase
1. Acesse [supabase.com](https://supabase.com/) e crie um projeto gratuito.
2. No menu lateral, vá em **SQL Editor** -> **New query**.
3. Cole o conteúdo de `supabase/schema.sql` e clique em **Run**.

## 2. Configurar Login com Google
1. No [Google Cloud Console](https://console.cloud.google.com/):
   - Crie um projeto (ou use um existente).
   - Vá em **APIs e Serviços** -> **Tela de permissão OAuth** (configure como *Externo* e adicione seu e-mail em usuários de teste se ainda estiver em teste).
   - Vá em **Credenciais** -> **Criar credenciais** -> **ID do cliente OAuth** (tipo **Aplicativo da Web**).
   - Em **URIs de redirecionamento autorizados**, adicione a URL de callback do Supabase:
     `https://<SEU-PROJECT-REF>.supabase.co/auth/v1/callback`
   - Copie o **Client ID** e o **Client Secret**.
2. No painel do **Supabase**:
   - Vá em **Authentication** -> **Providers** -> **Google**.
   - Ative o Google e cole o **Client ID** e o **Client Secret**.
   - Vá em **Authentication** -> **URL Configuration** -> **Redirect URLs** e adicione:
     - A URL de redirect da extensão (aparece na janela de **Configurações** dentro da extensão, no formato `https://<ID-DA-EXTENSAO>.chromiumapp.org/`).
     - A URL onde você hospedar a pasta `pwa/` (ex: `https://seu-usuario.github.io/leituras-hq/` ou `http://localhost:8080/` para testes locais).

## 3. Conectar a Extensão e o PWA
1. No Supabase, vá em **Project Settings** -> **API** e copie:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public key**
2. Você tem duas opções:
   - **Pela interface (mais fácil):** Clique no ícone de engrenagem (`⚙`) na extensão ou no PWA e cole a URL e a `anon key`.
   - **No código (para já vir pronto ao publicar):** Edite `config.js` (na raiz da extensão) e `pwa/config.js` com os mesmos valores.

## 4. Hospedar o PWA gratuitamente (opcional, para abrir no iOS / Chrome Android)
A pasta `pwa/` é 100% estática. Basta subir o conteúdo de `pwa/` em qualquer hospedagem gratuita:
- **GitHub Pages**
- **Vercel** / **Netlify** / **Cloudflare Pages**

Depois de abrir no navegador do celular, use **"Adicionar à tela inicial"** (Instalar app) para usar como aplicativo!
