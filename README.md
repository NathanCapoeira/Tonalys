# Tonalys · Fundação técnica

**Ouça. Compreenda. Crie.** O laboratório reúne ferramentas de percepção auditiva para explorar escalas, testar o piano e praticar notas e intervalos. O histórico fica no navegador, em IndexedDB.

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
| `src/components/` | Laboratório, dois exercícios, teclado, controles de áudio e histórico. |
| `src/style.css` e `vite.config.ts` | Tokens Tailwind, fontes locais, manifest e precache PWA. |

A identidade sonora usa MIDI e classe de altura. A grafia usa o nome da nota, a oitava escrita e o intervalo desde a tônica. Por exemplo, B♯3 e C4 têm o mesmo MIDI e oitavas escritas diferentes. Em Dó pentatônica maior, Sol é o quarto item e o quinto grau. A escala blues escreve seu trítono como quinta diminuta e a cromática usa uma grafia ascendente definida em relação à tônica. Respostas por nome podem ser avaliadas por classe de altura ou por grafia contextual. A identificação de grau usa as grafias do contexto selecionado.

A questão e a correção sonora usam o mesmo plano MIDI. O gerador de intervalos seleciona entre fundamentais que acomodam todas as alternativas, de modo que a posição da nota inicial não revele a resposta. O laboratório cancela a sequência anterior quando começa uma nova. Uma tentativa guarda as repetições bem-sucedidas da pergunta antes da correção, excluindo audições da referência e da comparação. A sessão é registrada junto com a primeira tentativa e uma recarga inicia uma nova sessão.

## Amostras de piano

**Salamander Grand Piano**, gravações de um Yamaha C5 por **Alexander Holm**, licenciadas sob [CC BY 3.0 Unported](https://creativecommons.org/licenses/by/3.0/). A origem dos 30 MP3 redistribuídos é a [coleção Tone.js, revisão efd8296](https://github.com/Tonejs/audio/tree/efd8296360f9526e379bfbe5c1698ff54d6a1d34/salamander). Os arquivos originais, o aviso da coleção e o texto legal estão em [`public/piano/`](public/piano/). Consulte [os créditos](public/piano/CREDITOS.txt).

A cobertura vai de A0 a C8. Cada voz usa a gravação mais próxima e aplica uma razão de transposição em temperamento igual. O conjunto MP3 tem uma camada por altura amostrada. A intensidade controla o ganho, sem troca de camada ou simulação de pedal.

## Escopo e extensão

A suíte unitária e de integração cobre frequências, todas as combinações de escala e tônica oferecidas no laboratório, enarmonia, exercícios, agendamento e histórico. A suíte de navegador cobre o fluxo real de exercícios, IndexedDB após recarga, Web Audio com amostras decodificadas, recuperação de falha, layout estreito e áudio offline. A execução em Chromium automatizado não certifica dispositivos físicos ou outros navegadores.

Para uma futura Fase 02, os geradores podem produzir o mesmo contrato `Exercise` e a seleção adaptativa pode consultar `summarize()` e o histórico de tentativas. A Fase 01 registra os dados locais necessários para esse trabalho.
