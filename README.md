# Página de vendas — Guía Maestra de Acabados en Crochet

Site estático com os três links de checkout Hotmart configurados, publicado pelo GitHub e pela Vercel. Os arquivos servidos são `index.html` e `img/`; não há build, dependências ou variáveis de ambiente.

## Antes de abrir as vendas

1. Checkouts configurados: Kit Básico (US$ 3.90), Plan Completo normal (US$ 8.90, oferta `e9t3l8tx`) e Plan Completo promocional (US$ 6.90, oferta `gmbhtqas`). O Básico usa `https://pay.hotmart.com/K108895507F?checkoutMode=10`. As duas ofertas do Completo usam o produto `F108891261E` e `checkoutMode=10`. O botão Básico abre o popup; nele, o comprador pode aceitar o Completo promocional ou continuar com o Básico. Os links preservam UTM, SRC e SCK da página.
2. Confirmar o endereço final do site e trocar `og:image` por URL absoluta de `img/social-crochet.webp`.
3. Conferir no checkout as condições exibidas na página: US$ 3.90 e US$ 8.90, garantia de 7 dias, entrega imediata por e-mail e acesso vitalício.
4. Validar a página publicada em celular e computador, inclusive imagens, botões, carrossel e popup. A validação no navegador e nos checkouts será feita pelo proprietário.

## GitHub e Vercel

Esta pasta pode ser usada como a raiz de um repositório GitHub. Na Vercel, importe o repositório, escolha o preset **Other** e sirva a raiz do projeto, sem comando de build. `index.html` deve ficar na raiz do repositório, ao lado de `img/`.

A página usa Google Fonts e o script externo do Pixel da Meta; as imagens e os demais estilos e scripts são locais. Não coloque PDFs dos entregáveis, arquivos de análise, backups ou materiais de trabalho neste repositório público.

## Validação do pacote

As 28 imagens referenciadas existem e os seis destinos de rolagem interna existem. O verificador antigo da skill ainda exige `.plans-timer`, componente removido da página por solicitação do proprietário; esse diagnóstico não deve ser corrigido recolocando o contador. Os links de checkout foram fornecidos pelo proprietário e ativados nos respectivos botões, incluindo os dois destinos do popup.

## Pixel da Meta

Pixel `1485843849540360` instalado uma única vez, enviando somente `PageView` no carregamento. A configuração automática está desativada (`autoConfig: false`), e o fallback para navegadores sem JavaScript também envia somente `PageView`. A página não dispara eventos de clique, `InitiateCheckout` ou `Purchase`; checkout e compra ficam na integração da Hotmart. Não há API de Conversões nem token no HTML ou na Vercel.
