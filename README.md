# Sketchbook

Caderno de experimentos com p5.js 2, TypeScript e Astro estático. 🦆

Use Node.js 22.23.4 ou superior e pnpm. Na raiz do projeto, execute
`pnpm install` e `pnpm dev`. Abra [localhost:4444](http://localhost:4444).
No WSL, execute os comandos no Ubuntu e deixe o launcher `code` do VS Code no PATH.

## Criar e experimentar

- **New sketch** cria o próximo `src/sketches/lab/untitled-001.sketch.ts`, abre o VS Code e navega para o sketch. Use a seta ao lado para escolher um nome e uma pasta existente. **Open in VS Code** reabre o arquivo. Se o launcher falhar, a página mostra o caminho.
- Exporte `setup()` e `draw()` do arquivo `.sketch.ts`. O Sketchbook cria o canvas e fornece as funções globais do p5. Arquivos auxiliares podem ficar na mesma pasta.
- Em desenvolvimento, os parâmetros ficam salvos no navegador por sketch e sobrevivem ao HMR. A seta de cada controle restaura seu valor inicial. **Restart** reinicia mantendo os valores atuais, inclusive no site publicado. **Reset all** restaura os padrões e reinicia.
- **Capture preview** atualiza a capa em `public/previews/<slug>.preview/`. Versione a pasta com o sketch. Ela contém `poster.webp` e, quando possível, `preview.webm` ou `preview.mp4` de aproximadamente 3 s, até 640 px e 24 fps. A capa exige codificação WebP. Sketches com `noLoop()` ou sem gravação compatível recebem só o poster.
- **Delete sketch** pede confirmação na página do sketch. Remove o arquivo local, os arquivos da capa e os parâmetros salvos desse sketch no navegador. Arquivos sem controle de versão podem ser perdidos permanentemente. Cancele com Escape ou **Cancel**. Termine ou cancele uma captura antes de excluir.

Criar e excluir sketches, abrir o editor e salvar capas são ações exclusivas do desenvolvimento local. A galeria publicada usa os arquivos do build. As capas animadas tocam automaticamente sem som quando visíveis e pausam fora da tela ou em segundo plano. A preferência por movimento reduzido mantém o poster.

## Exportar

**Export** baixa somente o canvas na resolução física atual, incluindo a densidade de pixels. Funciona também no site estático.

- **PNG**, **WebP** ou **JPEG** salvam uma imagem. Os dois últimos permitem ajustar a qualidade quando disponíveis.
- **GIF** usa 10 fps, até 5 s e um limite de 120 milhões de pixels somados entre os frames. A codificação pode tornar a amostragem mais lenta. Pixels transparentes ficam sobre preto.
- **WebM** ou **MP4** dependem do navegador. Escolha duração, fps e bitrate desejados. A gravação é em tempo real, sem áudio, e os valores efetivos podem variar. Mantenha a aba visível. **Stop** baixa o trecho gravado e **Cancel** descarta a captura.

Você pode ajustar os parâmetros durante a gravação. Redimensionar o canvas, reiniciar ou sair da página interrompe a captura. Conteúdo externo sem permissão de leitura pelo navegador pode impedir a exportação.

## Verificar

```sh
pnpm check
pnpm lint
pnpm test
pnpm build
pnpm preview
```
