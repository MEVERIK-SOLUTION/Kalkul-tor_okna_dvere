# Openings 3D Calculator (Okna & Dveře)

Jednostránková webová aplikace (bez build procesu) pro:
- evidenci a kalkulaci výměny otvorů (okna/dveře/portály),
- 3D vizualizaci (Three.js) s realistickými materiály (PVC / dřevo / hliník / dřevohliník),
- export/import JSON,
- generování PDF nabídky (jsPDF),
- ukládání projektů do localStorage.

## Nasazení na Vercel (stejně jako Office agent)

### Varianta A: GitHub → Vercel (doporučeno)
1. Vytvoř nové repo (např. `openings-3d-calculator`).
2. Nahraj sem soubory z této složky (root):
   - `index.html`
   - `styles.css`
   - `app.js`
   - `vercel.json`
3. Na Vercelu:
   - Import Project → vyber repo
   - Framework preset: **Other**
   - Build command: **None**
   - Output directory: **/** (root)
   - Deploy

### Varianta B: Drag & Drop
- Na Vercelu lze vytvořit projekt a nahrát složku jako statický web (záleží na účtu / UI verzi).

## Poznámka ke katalogu
Katalog je ukázkový, názvy řad jsou inspirované veřejně dostupnými informacemi o nabídce materiálů/produktů:
- VEKRA (okna, portály, materiály) – viz web VEKRA
- PKS okna (okna/dveře, materiály) – viz web PKS okna

Ceny v aplikaci jsou modelové (nejsou oficiální ceník).
