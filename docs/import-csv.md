# Importing the squad from CSV

The app's **Importa CSV** window takes a CSV file or rows pasted from a spreadsheet. A template is in [`rosa-modello.csv`](rosa-modello.csv); the window also has buttons to copy the template and the instructions for ChatGPT.

## Columns

With a header row the column order is free and the names are matched case- and accent-insensitively (Italian or English). Without a header the order is: Nome, Ruolo, Età, OVR, Potenziale, Nazionalità, Ingaggio, Contratto, Altezza, Piede.

| Field | Accepted headers | Accepted values |
|---|---|---|
| Name (required) | Nome, Giocatore, Name, Player | any text; quote it if it contains the separator (`"Rossi, Mario"`) |
| Age (required) | Età, Eta, Age | number |
| Position | Ruolo, Pos, Posizione, Position | Italian (POR, DC, TS, TD, ES, ED, CDC, CC, COC, AS, AD, ATT) or English (GK, CB, LB, RB, LWB, RWB, CDM, CM, CAM, LM, RM, LW, RW, ST, CF) |
| Alternative positions | Ruoli alternativi, Altri ruoli, Ruoli, Alt | list separated by commas, slashes, spaces or `·` (`TS·TD·ES`); the main position is dropped from it |
| OVR, Potential | OVR, Overall / Pot, Potenziale, Potential | number |
| Nationality | Naz, Nazionalità, Nation, Nationality | three-letter code (ENG, SCO, WAL, NIR, IRL count as home nations) |
| Weekly wage, Market value | Ingaggio, Stipendio, Stip., Wage / Valore, Valore di mercato, Value | `6500`, `€6.500`, `5k`, `€1,2M` (amounts are in euros) |
| Contract | Contratto, Scadenza, Contract | the last year found: `2029`, `30/06/2029` |
| Remaining contract | Durata, Durata contratto | as the game shows it, `1a 11m`: converted to the end year from the career's season start year (contracts end in June, so with the season starting in 2027, `1a 11m` → 2029) |
| Height | Altezza, Alt., Height | `188` or `1,88` |
| Foot | Piede, Foot | Destro/Sinistro, Right/Left |
| Attributes | the FC 26 Italian name (Velocità scatto, Passaggio corto, Lettura difensiva…) or the game's abbreviation (VSc, Acc, PasC, Let, Tuf, Rif…); English names work too | number; saved in the player card |

Separator: semicolon, comma or tab (detected from the first row). Files saved by Excel (with BOM) work.

## Re-importing

Players already in the squad are matched by name. With **Aggiorna i giocatori già in rosa** checked (default) only the fields present in the file are updated — OVR, wage, attributes… — and nothing the file leaves out is blanked; attributes are merged. Unchecked, those rows are skipped. Useful at the start of each season to refresh OVRs.

## From screenshots with ChatGPT

Copy the instructions from the import window (**Copia le istruzioni per ChatGPT**), paste them into ChatGPT together with the FC 26 screenshots, and import the CSV it returns. Always check the preview: one misread OVR skews every calculation.

## PlayStyles

An optional `PlayStyles` column (also `Stili di gioco`) holds the player's PlayStyles as the game shows them, separated by commas: `Colpo di testa+, Rapido`. A PlayStyle+ ends with `+`; `PS+ Rapido` and `Rapido (+)` are read the same way.

## Market profiles

"Importa profili" in the Mercato section takes the same columns, plus `Club`, `Campionato` and `Prezzo` (the fee the selling club asks). `Ingaggio` is the wage the player asks.

## From photos

The squad import, the market profiles import and the signing form can read FC 26 screenshots or photos of the TV
directly ("Leggi le foto", "Compila dalle foto"). The images go to Claude on the viewer's own account, with the same
instructions given for ChatGPT, which describe the screens the group sends:

- squad, two per player: "Piani di crescita" (the player is the highlighted row; the title is the growth plan, not the
  name) with the six summaries and every attribute, and the "Attributi" card (OVR, roles, flag, age, height, foot);
- market, three per player: "Stili di gioco" (names written under the icons, gold = PlayStyle+), "Tecnica", "Fisico"
  and "Mentale"; on photos taken at an angle the numbers sit a little below their labels, so values are paired with
  labels by order, not by distance.

What was read is checked before anything is saved: the six summaries (Velocità, Tiro, Passaggi, Dribbling, Difesa,
Fisico) are recomputed from the attributes with FC's weights (`FACE_STATS` in `app/dof.js`; read right, they agree within
half a point) and every outfield player must have all 29 attributes. The preview's "Lettura" column names what does not
add up. Rows of the same player are merged across photos and calls, and names match tolerantly ("L. Rossi", "Leo Rossi",
"ROSSI"), so an update keeps the saved name. Wage, value and contract are not on these screens: an update leaves them as
they are. A new signing goes through "Nuovo acquisto" (budget, checks, rationale), not through the squad import, which
warns about players it does not find in the squad. The artifact declares `sample` with `images: true` for this.
