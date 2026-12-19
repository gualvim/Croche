# Página de vendas — Guía Maestra de Acabados en Crochet

Página estática com os três links de checkout Hotmart configurados, publicada pelo GitHub e pela Vercel. Os arquivos públicos são `index.html` e `img/`. A função Node.js `api/meta-pageview.js` envia o PageView pela API de Conversões; não há build nem dependências externas.

## Antes de abrir as vendas

1. Checkouts configurados: Kit Básico (US$ 3.90), Plan Completo normal (US$ 8.90, oferta `e9t3l8tx`) e Plan Completo promocional (US$ 6.90, oferta `gmbhtqas`). O Básico usa `https://pay.hotmart.com/K108895507F?checkoutMode=10`. As duas ofertas do Completo usam o produto `F108891261E` e `checkoutMode=10`. O botão Básico abre o popup; nele, o comprador pode aceitar o Completo promocional ou continuar com o Básico. Todos os links repassam `utm_*`, `src`, `sck` e `xcod`, preservando os parâmetros próprios do checkout.
2. Confirmar o endereço final do site e trocar `og:image` por URL absoluta de `img/social-crochet.webp`.
3. Conferir no checkout as condições exibidas na página: US$ 3.90 e US$ 8.90, garantia de 7 dias, entrega imediata por e-mail e acesso vitalício.
4. Validar a página publicada em celular e computador, inclusive imagens, botões, carrossel e popup. A validação no navegador e nos checkouts será feita pelo proprietário.

## GitHub e Vercel

Esta pasta pode ser usada como a raiz de um repositório GitHub. Na Vercel, importe o repositório, escolha o preset **Other** e sirva a raiz do projeto, sem comando de build. `index.html` deve ficar na raiz do repositório, ao lado de `img/`.

A página usa Google Fonts e o script externo do Pixel da Meta; as imagens e os demais estilos e scripts são locais. Não coloque PDFs dos entregáveis, arquivos de análise, backups ou materiais de trabalho neste repositório público.

## Validação do pacote

As 28 imagens referenciadas existem e os seis destinos de rolagem interna existem. O verificador antigo da skill ainda exige `.plans-timer`, componente removido da página por solicitação do proprietário; esse diagnóstico não deve ser corrigido recolocando o contador. Os links de checkout foram fornecidos pelo proprietário e ativados nos respectivos botões, incluindo os dois destinos do popup.

## Atribuição dos checkouts Hotmart

O script `upgrade-popup-js` aceita qualquer chave `utm_*` (letras, números e sublinhado), além de `src`, `sck` e `xcod`. Não repassa a query inteira: parâmetros como `off`, `checkoutMode` e tokens da página não sobrescrevem os destinos de checkout. Os parâmetros de rastreamento são normalizados para minúsculas e deduplicados; em entradas repetidas, vence o último valor não vazio. `URL`/`URLSearchParams` fazem a codificação dos valores uma única vez, incluindo `|` como `%7C`.

Os quatro links Hotmart (gatilho Básico, continuar com Básico, Completo promocional e Completo normal) são preparados no carregamento e atualizados nos cliques. A atribuição é guardada em `sessionStorage`, na chave `sos-crochet:checkout-tracking:v1`, e reutilizada ao recarregar ou retornar ao site sem query na mesma sessão da aba. Uma URL com novos parâmetros de rastreamento substitui o conjunto salvo para não misturar campanhas. Se o storage estiver indisponível, o repasse da URL e a memória da página continuam funcionando; apenas a recuperação após recarregar fica indisponível. Não há persistência entre sessões nem gravação de parâmetros fora do filtro.

Teste local completo: `node --test tests/*.test.cjs`. O site não tem etapa de build; os arquivos estáticos e a função Node.js são publicados diretamente pela Vercel.

## Dashboard tracker

Snippet fornecido pelo proprietário instalado uma vez no `head`, com `defer`, origem `https://campaign-desk-collector-production.alvimtracker.workers.dev/tracker.js`, `data-site="49914a3f-b165-49b1-914d-0426292cfe79"`, `data-view-content="auto"` e `referrerpolicy="origin"`. O widget está associado a `miaccesovip.com`. A Vercel redireciona `soscrochet.vercel.app` para o novo domínio com status 307, preservando o caminho e os parâmetros de atribuição.

O código externo consultado envia PageView, ViewContent automático e InitiateCheckout para o coletor do dashboard; não chama `fbq`. O botão Básico é protegido com `preventDefault` na fase de captura, antes da execução do tracker defer: abrir o diálogo não deve causar saída para o checkout nem registrar InitiateCheckout no dashboard. Os links finais do diálogo e o Completo continuam disponíveis ao tracker. Os UTMs e SCK já preenchidos nos links são preservados pelo código externo consultado.

## Pixel e API de Conversões da Meta

Pixel `1485843849540360`, somente `PageView`. A configuração automática está desativada (`autoConfig: false`). O fallback sem JavaScript envia somente PageView pelo navegador. A página não dispara `InitiateCheckout` ou `Purchase`; checkout e compra ficam na integração da Hotmart.

Cada carregamento gera um ID único compartilhado por `eventID` no Pixel e `event_id` na API. O envio ao servidor acontece uma vez, após 1 segundo ou na saída da página (o que ocorrer primeiro), sem bloquear navegação. O pixel funciona mesmo se a API estiver indisponível. A API usa IP, user-agent e cookies `_fbp`/`_fbc` disponíveis; se existir `fbclid` real na URL, pode compor o `fbc`. Não coleta nome, e-mail ou telefone.

### Ativação na Vercel

1. Projeto `sos_croche` → Settings → Environment Variables.
2. Adicionar `META_CAPI_ACCESS_TOKEN` com o token do conjunto de dados/pixel acima, tipo **Secret** e ambiente **Production**. Não usar prefixo público nem colocar o token no HTML ou no Git.
3. Salvar e fazer **Redeploy** do último deployment de produção. Alterar a variável não atualiza deployments existentes.
4. Opcional para validação: cadastrar `META_CAPI_TEST_EVENT_CODE` com o código de Eventos de teste da Meta, redeployar, conferir e remover a variável ao terminar (seguido de novo redeploy).
5. No Gerenciador de Eventos, conferir PageView recebido por Navegador e Servidor com o mesmo ID e deduplicação. A validação no navegador será feita pelo proprietário.

Sem token, a função responde `503 not_configured` e o PageView do navegador continua funcionando. Em Preview, não há envio pela API. O endpoint aceita POST JSON de `https://miaccesovip.com` e `https://soscrochet.vercel.app` para as páginas `/` e `/index.html` da origem da requisição. O evento, o pixel e o destino Meta são fixos. Mudanças de domínio devem ser atualizadas tanto no HTML como na função. Usa Graph API `v25.0`; o token nunca é devolvido ao cliente nem registrado em logs. Valores arbitrários da query e fragmentos são excluídos de `event_source_url`.

### Verificação local

Execute `node --test tests/*.test.cjs`. Os testes simulam a Meta e não enviam eventos reais. O ZIP inclui `api/meta-pageview.js`: publicar somente o HTML em hospedagem estática mantém apenas o Pixel; o envio de servidor exige a função e o segredo na Vercel.
