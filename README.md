# Página de vendas — Guía Maestra de Acabados en Crochet

Site estático pronto para receber os links de checkout e ser publicado pelo GitHub e pela Vercel. Os arquivos servidos são `index.html` e `img/`; não há build, dependências ou variáveis de ambiente.

## Antes de abrir as vendas

1. Receber as três URLs HTTPS: Kit Básico (US$ 4.90), Plan Completo normal (US$ 9.90) e Plan Completo promocional (US$ 7.90). Inserir as duas primeiras nos respectivos `.botao-checkout` e a terceira na variável `CHECKOUT_PROMOCIONAL_COMPLETO` de `script#upgrade-popup-js`. No botão Básico, manter `role="button"`, `aria-haspopup` e `aria-controls`, pois ele abre o popup. Remover os marcadores de checkout pendente e o estado desabilitado dos links que forem ativados. Conferir os três destinos e a passagem de UTM, SRC e SCK.
2. Confirmar o endereço final do site e trocar `og:image` por URL absoluta de `img/social-crochet.webp`.
3. Conferir no checkout as condições exibidas na página: US$ 4.90 e US$ 9.90, garantia de 7 dias, entrega imediata por e-mail e acesso vitalício.
4. Validar a página publicada em celular e computador, inclusive imagens, botões, carrossel e popup. Não tratar os botões atualmente desativados como checkout funcional.

## GitHub e Vercel

Esta pasta pode ser usada como a raiz de um repositório GitHub. Na Vercel, importe o repositório, escolha o preset **Other** e sirva a raiz do projeto, sem comando de build. `index.html` deve ficar na raiz do repositório, ao lado de `img/`.

A página usa Google Fonts; o restante das imagens, estilos e scripts é local. Não coloque PDFs dos entregáveis, arquivos de análise, backups ou materiais de trabalho neste repositório público.

## Validação do pacote

As 28 imagens referenciadas existem e os seis destinos de rolagem interna existem. O verificador antigo da skill ainda exige `.plans-timer`, componente removido da página por solicitação do proprietário; esse diagnóstico não deve ser corrigido recolocando o contador. Os avisos de checkout permanecem até receber os links reais.
