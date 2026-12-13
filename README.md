# Desapega de Casa

Classificados responsivo para publicar itens de casa com várias fotos, preço, categoria, descrição e contato por WhatsApp.

## Backend compartilhado (Google Sheets + Apps Script)

O site usa o Apps Script em `app.js` para listar e publicar anúncios para todos. A planilha guarda os dados dos anúncios e o Apps Script envia fotos para uma pasta pública do Google Drive.

1. Abra a planilha Google usada para os anúncios e entre em **Extensões → Apps Script**.
2. No editor do Apps Script, abra **Configurações do projeto** e habilite a exibição do arquivo de manifesto `appsscript.json`.
3. Substitua `Code.gs` pelo conteúdo de [apps-script/Code.gs](apps-script/Code.gs) e o manifesto pelo [apps-script/appsscript.json](apps-script/appsscript.json). Esse manifesto deixa o Apps Script detectar automaticamente os escopos usados pelo código.
4. Salve. No menu de funções, escolha `autorizarPermissoes` e clique em **Executar**. Na tela do Google, aceite o acesso à planilha e ao Drive. Apenas colar o manifesto não autoriza o acesso. Isso é necessário para o script criar a pasta e armazenar as fotos. Depois execute `doGet` para criar/atualizar a aba “Anúncios”.
5. Abra **Implantar → Gerenciar implantações**, clique no lápis, escolha **Nova versão** e implante como aplicativo da web executado como você, com acesso público.
6. Mantenha a URL /exec cadastrada em `app.js`. Se o Google mostrar uma URL diferente, atualize a constante `API_URL`.

O código secreto de cada anúncio fica salvo no armazenamento local do navegador de quem publicou. Se esse armazenamento for apagado ou o anúncio for publicado em outro aparelho, será necessário manter uma cópia do código para gerenciá-lo.

As fotos enviadas ficam visíveis a qualquer pessoa com o link, como os próprios anúncios. O Google Drive precisa permitir arquivos compartilhados por link. Apps Script não permite configurar cabeçalhos CORS personalizados; o site usa chamadas GET e POST simples para evitar preflight.

## GitHub Pages

O workflow em `.github/workflows/pages.yml` publica o site automaticamente quando há alterações na branch `main`. Veja a aba **Actions** para acompanhar o deploy.

Endereço do site: https://heitorau.github.io/desapega-de-casa/
