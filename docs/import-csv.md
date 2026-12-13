# Importing the squad from CSV

The app's **Importa CSV** window takes a CSV file or rows pasted from a spreadsheet. A template is in [`rosa-modello.csv`](rosa-modello.csv); the window also has buttons to copy the template and the instructions for ChatGPT.

## Columns

With a header row the column order is free and the names are matched case- and accent-insensitively (Italian or English). Without a header the order is: Nome, Ruolo, Età, OVR, Potenziale, Nazionalità, Ingaggio, Contratto, Altezza, Piede.

| Field | Accepted headers | Accepted values |
|---|---|---|
| Name (required) | Nome, Giocatore, Name, Player | any text; quote it if it contains the separator (`"Rossi, Mario"`) |
| Age (required) | Età, Eta, Age | number |
| Position | Ruolo, Pos, Posizione, Position | Italian (POR, DC, TS, TD, ES, ED, CDC, CC, COC, AS, AD, ATT) or English (GK, CB, LB, RB, LWB, RWB, CDM, CM, CAM, LM, RM, LW, RW, ST, CF) |
| Alternative positions | Ruoli alternativi, Altri ruoli, Alt | list separated by commas, slashes or spaces |
| OVR, Potential | OVR, Overall / Pot, Potenziale, Potential | number |
| Nationality | Naz, Nazionalità, Nation, Nationality | three-letter code (ENG, SCO, WAL, NIR, IRL count as home nations) |
| Weekly wage, Market value | Ingaggio, Stipendio, Wage / Valore, Valore di mercato, Value | `6500`, `€6.500`, `5k`, `€1,2M` (amounts are in euros) |
| Contract | Contratto, Scadenza, Contract | the last year found: `2029`, `30/06/2029` |
| Height | Altezza, Height | `188` or `1,88` |
| Foot | Piede, Foot | Destro/Sinistro, Right/Left |
| Attributes | the attribute's Italian name, e.g. Velocità, Passaggio corto, Finalizzazione | number; saved as the player's key attributes |

Separator: semicolon, comma or tab (detected from the first row). Files saved by Excel (with BOM) work.

## Re-importing

Players already in the squad are matched by name. With **Aggiorna i giocatori già in rosa** checked (default) only the fields present in the file are updated — OVR, wage, attributes… — and nothing the file leaves out is blanked; attributes are merged. Unchecked, those rows are skipped. Useful at the start of each season to refresh OVRs.

## From screenshots with ChatGPT

Copy the instructions from the import window (**Copia le istruzioni per ChatGPT**), paste them into ChatGPT together with the FC 26 screenshots, and import the CSV it returns. Always check the preview: one misread OVR skews every calculation.
