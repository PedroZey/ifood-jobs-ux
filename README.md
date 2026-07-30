# Auditoria de UI/UX — página de vagas do iFood

Análise independente da página pública [carreiras.ifood.com.br/jobs](https://carreiras.ifood.com.br/jobs/),
com 19 achados de interface e acessibilidade. Cada número foi medido em navegador,
e os scripts de medição estão neste repositório para que qualquer pessoa possa repetir.

**Página publicada:** https://pedrozey.github.io/ifood-jobs-ux/

Inspecionado em 29 de julho de 2026. Sem vínculo com o iFood, sem dado interno:
tudo veio do HTML público.

---

## O achado principal

Filtrar por **"Sênior"** devolve **19 resultados**. Existem **28**.

As 9 que faltam são vagas sênior de engenharia cujo campo de senioridade vem vazio
no HTML — Backend, Cybersecurity, Data Security, Application Security, Android, QA,
Threat Intelligence. A senioridade está escrita no título de todas elas, mas o filtro
lê o campo, e o campo está em branco.

```
$ npm run measure:invisible

as 11 vagas com senioridade VAZIA:
  - Senior Backend Software Engineer - Delivery Intelligence
  - Senior Cybersecurity Awareness Engineer
  - Senior Data Security Engineer
  ...

apos filtrar por "Senior": 19 vagas
vagas com "Senior/Sênior" NO TITULO mas campo vazio: 9
  - Senior Backend Software Engineer   ->  INVISIVEL no filtro
  ...
total invisivel ao filtro: 11 de 11
```

## O achado mais visível

O filtro de senioridade exibe **1 das 5 opções**, e mesmo essa aparece cortada ao meio.

O popover é `position: absolute`. Três níveis acima existe uma `<section>` com
`overflow: hidden` que termina em `y = 448px`, o pixel exato onde o banner vermelho
acaba. O painel iria até `y = 564px`. **116px são recortados.**

O mesmo padrão corta o tooltip dos botões de ordenação, no sentido oposto: ele sobe
58px e perde 30px dos 48, incluindo a linha de texto. Você passa o mouse e vê uma
tarja cinza vazia.

Uma causa, dois componentes.

---

## Como reproduzir

Requer Node 18+.

```bash
npm install
npm run setup          # baixa o Chromium do Playwright
```

### Medições na página real do iFood

| Comando | O que mede |
|---|---|
| `npm run measure:jobs` | Coleta as 85 vagas e o custo de renderizar tudo de uma vez |
| `npm run measure:gaps` | Encontra os campos vazios nos cards |
| `npm run measure:invisible` | Prova que o filtro esconde as 9 vagas sênior |
| `npm run measure:tooltip` | Mede o recorte do tooltip de ordenação |
| `npm run measure:risk` | Levanta os riscos de aplicar a correção |
| `npm run proof:fix` | Injeta a correção na página real e mede o resultado |

O `proof:fix` é o mais interessante: aplica `position: fixed` com as coordenadas
calculadas no DOM de produção e mede as opções visíveis antes e depois.

```
before: { total: 5, fully: 0, labels: [] }
after:  { total: 5, fully: 5, labels: ["Pleno","Sênior","Júnior","Especialista","Gerente"] }
width: 204   aligned: true   gap: 8   ulScrolls: false
```

### Testes do protótipo

```bash
npm test
```

225 asserções em cinco suítes, cobrindo os dois modos da réplica: que o **ANTES**
reproduz os defeitos fielmente (o painel recorta 116px, o reclique não fecha, o
tooltip perde 30px) e que o **DEPOIS** os corrige sem regressão.

---

## O protótipo

`index.html` é um arquivo único, sem dependência externa. Contém uma réplica da
página construída a partir dos valores computados do site real — `#B2050E`,
`#EA1D2C`, `#717171`, raio 40px nos campos, card com raio 10px e sombra
`0 2px 20px rgba(0,0,0,.15)` — com um seletor **Antes / Depois**.

No modo **ANTES** os defeitos estão reproduzidos estruturalmente, não desenhados: o
mesmo `overflow: hidden` no ancestral, o mesmo `max-height: 160px` na lista, o mesmo
gatilho que só sabe abrir. Dá para clicar duas vezes no filtro e ver que ele não fecha.

No modo **DEPOIS** o mesmo componente funciona, operável por teclado, com as 85 vagas
reais paginadas.

As vagas são as reais da página, incluindo as 11 com o campo de senioridade vazio.
Área e modelo de trabalho nos cards do DEPOIS são ilustrativos: esses campos existem
no ATS, não no HTML público.

---

## Os 19 achados

| ID | Severidade | Achado |
|---|---|---|
| F-01 | crítico | O filtro esconde 9 vagas sênior de engenharia |
| F-02 | crítico | Painel do filtro recortado pelo banner (116px) |
| F-03 | crítico | Tooltip da ordenação decapitado pela mesma causa (30px) |
| F-04 | crítico | Clicar no rótulo abre mas nunca fecha |
| F-05 | crítico | Filtros não aparecem na URL |
| F-06 | alto | Gatilho é `<input readonly>`, não um botão |
| F-07 | alto | Teclado não opera o filtro |
| F-08 | alto | `onFocus` abre o painel sem intenção |
| F-09 | alto | O rótulo do campo é o próprio valor |
| F-10 | alto | Nenhum contador de resultados |
| F-11 | alto | Sem chips de filtro ativo e sem "limpar filtros" |
| F-12 | alto | Ordenação sem rótulo em português e sem estado |
| F-13 | alto | 85 cards de uma vez, sem paginação |
| F-14 | médio | Localidades duplicadas (4 grafias de "Osasco") |
| F-15 | médio | 32 localidades sem busca, em lista de 160px |
| F-16 | médio | Senioridades fora de ordem |
| F-17 | baixo | Gatilho com a fonte padrão do navegador (13.33px) |
| F-18 | baixo | "Ver vaga" a 4,46:1, abaixo do mínimo AA de 4,5:1 |
| F-19 | baixo | `<ul>` de tags vazio em todos os 85 cards |

A [página publicada](https://pedrozey.github.io/ifood-jobs-ux/) traz a causa raiz de
cada um, a metodologia de medição e os diffs das correções.

---

## Riscos de implementação

Trocar `absolute` por `fixed` parece uma linha e não é. Quatro pontos que saíram de
rodar a correção no DOM de produção:

1. **A largura do painel não vem de `width`.** A regra usa `left: 0; right: 0`, então
   ao virar `fixed` essas âncoras passam a se referir à viewport e o painel estica de
   204px para 1424px. É obrigatório congelar a largura medida antes e zerar o `right`.
2. **A lista tem um segundo teto.** O `<ul>` traz `max-height: 160px` própria para
   245px de conteúdo; as duas alturas precisam ser recalculadas juntas.
3. **`fixed` descola ao rolar.** Medido: 8px de afastamento viram 308px após 300px de
   rolagem. Um listener de `scroll` e `resize` é parte da correção, não refinamento.
4. **O cabeçalho tem `z-index: 100`, o painel tem 10.** Quando o painel precisar
   inverter para cima, perde para o header.

O que **não** é risco, e foi a primeira coisa verificada: nenhum ancestral do filtro
tem `transform`, `filter`, `perspective`, `backdrop-filter`, `will-change` ou
`contain`. Qualquer um deles criaria um bloco de contenção novo e inviabilizaria a
abordagem.

---

## Licença

MIT para o código deste repositório. As marcas, cores e conteúdo editorial do iFood
pertencem ao iFood e aparecem aqui apenas para fins de análise.

---

Pedro Moreno — [linkedin.com/in/pedrohsmoreno](https://www.linkedin.com/in/pedrohsmoreno/)
