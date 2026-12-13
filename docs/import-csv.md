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

Both import dialogs (squad and market profiles) can read FC screenshots or photos of the screen directly: pick the
images and press "Leggi le foto". They go to Claude on the viewer's own account, with the same instructions given for
ChatGPT, and the CSV it writes lands in the text box, where the usual preview is the check before importing. More
photos than one call accepts are read in turns; rows of the same player (list, profile, attributes) are merged into
one, the first value read winning. The artifact declares `sample` with `images: true` for this.
