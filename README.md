# Tonalys · Fundação técnica

**Ouça. Compreenda. Crie.** O laboratório reúne ferramentas de percepção auditiva para explorar escalas, testar o piano e praticar seis modalidades auditivas. O histórico fica no navegador, em IndexedDB.

## Executar localmente

Use Node.js 24 (veja `.nvmrc`) e npm. A aplicação funciona em localhost ou HTTPS.

```sh
npm ci
npm run dev
```

Para validar o build e a PWA:

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

O Playwright inicia o servidor de produção na porta 4173. Para usar um Chromium instalado, defina `PLAYWRIGHT_CHROMIUM_EXECUTABLE` com o caminho do executável. Para testar manualmente, execute `npm run preview`, abra a URL local e aguarde a instalação do service worker antes de desconectar. Clique em **Ativar áudio** ou toque uma tecla para liberar o contexto de áudio. Os arquivos necessários para a reprodução entram no cache junto com a aplicação.

## Arquitetura

| Local | Responsabilidade |
| --- | --- |
| `src/engines/music.ts` | Conversões MIDI/Hz, notas escritas, graus, transposição, intervalos e 15 escalas construídas com intervalos escritos. |
| `src/engines/audio-plan.ts` | Contrato de eventos com notas MIDI, tempo, duração e intensidade. Validação e agendamento independentes do navegador. |
| `src/engines/piano.ts` | Contexto Tone.js, decodificação, amostra mais próxima, polifonia e cancelamento por voz via Web Audio. |
| `src/engines/exercises.ts` | Geração, alternativas, avaliação, áudio da pergunta e trilhas de comparação. |
| `src/engines/learning.ts` e `src/store.ts` | Transações IndexedDB, consultas, métricas e estado reativo em Zustand. |
| `src/components/` | Laboratório, seis modalidades, teclado, controles de áudio e histórico. |
| `src/style.css` e `vite.config.ts` | Tokens Tailwind, fontes locais, manifest e precache PWA. |

A identidade sonora usa MIDI e classe de altura. A grafia usa o nome da nota, a oitava escrita e o intervalo desde a tônica. Por exemplo, B♯3 e C4 têm o mesmo MIDI e oitavas escritas diferentes. Em Dó pentatônica maior, Sol é o quarto item e o quinto grau. A escala blues escreve seu trítono como quinta diminuta e a cromática usa uma grafia ascendente definida em relação à tônica. Respostas por nome podem ser avaliadas por classe de altura ou por grafia contextual. A identificação de grau usa as grafias do contexto selecionado.

A questão e a correção sonora usam o mesmo plano MIDI. O gerador de intervalos seleciona entre fundamentais que acomodam todas as alternativas, de modo que a posição da nota inicial não revele a resposta. O laboratório cancela a sequência anterior quando começa uma nova. Uma tentativa guarda as repetições bem-sucedidas da pergunta antes da correção, excluindo audições da referência e da comparação. A sessão é registrada junto com a primeira tentativa e uma recarga inicia uma nova sessão.

## Amostras de piano

**Salamander Grand Piano**, gravações de um Yamaha C5 por **Alexander Holm**, licenciadas sob [CC BY 3.0 Unported](https://creativecommons.org/licenses/by/3.0/). A origem dos 30 MP3 redistribuídos é a [coleção Tone.js, revisão efd8296](https://github.com/Tonejs/audio/tree/efd8296360f9526e379bfbe5c1698ff54d6a1d34/salamander). Os arquivos originais, o aviso da coleção e o texto legal estão em [`public/piano/`](public/piano/). Consulte [os créditos](public/piano/CREDITOS.txt).

A cobertura vai de A0 a C8. Cada voz usa a gravação mais próxima e aplica uma razão de transposição em temperamento igual. O conjunto MP3 tem uma camada por altura amostrada. A intensidade controla o ganho, sem troca de camada ou simulação de pedal.

## Escopo e extensão

A suíte unitária e de integração cobre frequências, todas as combinações de escala e tônica oferecidas no laboratório, enarmonia, exercícios, agendamento e histórico. A suíte de navegador cobre o fluxo real de exercícios, IndexedDB após recarga, Web Audio com amostras decodificadas, recuperação de falha, layout estreito e áudio offline. A execução em Chromium automatizado não certifica dispositivos físicos ou outros navegadores.

Para uma futura Fase 02, os geradores podem produzir o mesmo contrato `Exercise` e a seleção adaptativa pode consultar `summarize()` e o histórico de tentativas. A Fase 01 registra os dados locais necessários para esse trabalho.

## Fase 02 · Treinamento auditivo

Abra **Exercícios**, escolha a modalidade, ajuste as configurações e gere uma questão. As modalidades são agrupadas por habilidade.

| Habilidade | Modalidade | Como responder |
| --- | --- | --- |
| Percepção tonal | Nota misteriosa | Escolha o nome, o grau ou uma tecla depois do contexto. Respostas pelo piano aceitam a mesma classe de altura em outra oitava. |
| Percepção tonal | Encontre a tônica | Identifique no piano a tônica de uma cadência, melodia ou escala com resolução maior ou menor. |
| Percepção intervalar | Reconhecimento de intervalos | Escolha a distância tocada em modo ascendente, descendente ou harmônico. |
| Memória melódica | Memória melódica | Insira de 2 a 8 notas na ordem ouvida. A correção verifica alturas exatas e a próxima questão fica mais longa após um acerto. |
| Percepção cromática | Nota intrusa | Marque a posição da única ocorrência fora da escala. A escala cromática não tem notas externas. |
| Percepção harmônica | Reconhecimento de acordes | Distinga tríades maiores, menores, diminutas e aumentadas, tocadas simultaneamente ou em arpejo. |

Na Nota misteriosa, o protocolo padrão toca a escala com a tônica superior, espera 450 ms, toca duas tônicas de 450 ms separadas por 150 ms, espera mais 450 ms e toca o alvo por 900 ms. O passo da escala é de 400 ms, com notas de 350 ms. Os controles permitem tocar qualquer trecho sem sortear outro alvo. No modo de início de sessão, o contexto tonal é marcado como ouvido após a reprodução terminar para a combinação de tônica, escala e oitava.

- `src/engines/tonal-context.ts` monta o Audio Plan. `src/engines/training.ts` gera e avalia as rodadas. `src/engines/training-state.ts` controla quando ouvir, cancelar e responder.
- O teclado de `src/components/keyboard.tsx` atende laboratório e treinamento. O áudio é agendado no relógio do Web Audio. A interface lê esse mesmo relógio, com timestamp de saída quando disponível, e usa a fase do evento para ocultar a altura nos desafios.
- O histórico mantém o IndexedDB na versão 1. Tentativas novas acrescentam campos opcionais para modalidade, configurações, duração em milissegundos e alturas. O identificador da questão impede registros duplicados. Um teste abre um banco com dados da Fase 01 e verifica a leitura junto aos novos campos.

A memória melódica avalia ordem e altura. As tríades usam posição fundamental. A sincronização visual depende da taxa de atualização da tela e foi exercitada no Chromium automatizado. A PWA mantém amostras e aplicação disponíveis após o precache. Os testes em Chromium com viewport estreito não equivalem à validação em aparelhos físicos.

## Publicar na Netlify

1. Na Netlify, abra **Add new project → Import an existing project** e escolha **GitHub**.
2. Autorize o acesso a `NathanCapoeira/Tonalys` e selecione esse repositório. Use `main` como branch de produção.
3. Mantenha o diretório base na raiz do repositório. O `netlify.toml` define Node.js 24, o comando `npm run build` e a pasta de publicação `dist`. O Tonalys não exige variáveis de ambiente adicionais.
4. Clique em **Deploy**. Depois do primeiro deploy, novos pushes para `main` disparam builds de produção. Abra o domínio HTTPS gerado e teste **Ativar áudio** no laboratório.

As telas usam fragmentos de URL, por exemplo `/#training`. O navegador solicita apenas `/`, então nenhum redirecionamento SPA é necessário. As amostras de `public/piano/` são publicadas em `/piano/` e carregadas da mesma origem. Uma amostra ausente deve retornar HTTP 404.

Na primeira visita com rede, aguarde a instalação do service worker antes de testar offline. O Workbox inclui HTML, manifesto, fontes, código e amostras no precache e usa revisões de conteúdo para atualizar arquivos com URL fixa. A Netlify exige revalidação do HTML, do script do service worker, do manifesto e dos arquivos de piano. Os arquivos com hash em `/assets/` podem ficar no cache HTTP por um ano. Quando o navegador detecta e ativa um novo service worker, a estratégia `autoUpdate` mantém o precache da versão atual. Para conferir uma atualização publicada, reabra o site online, aguarde a atualização e recarregue a página antes de testar offline novamente.
