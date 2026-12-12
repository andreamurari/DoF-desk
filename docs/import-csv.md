# Importing the squad from CSV

The app's **Import CSV** window takes a CSV file or rows pasted from a spreadsheet. A template is in [`squad-template.csv`](squad-template.csv); the window also has buttons to copy the template and the instructions for ChatGPT.

## Columns

With a header row the column order is free and the names are matched case- and accent-insensitively, in English or Italian. Without a header the order is: Name, Position, Age, OVR, Potential, Nationality, Wage, Contract, Height, Foot.

| Field | Accepted headers | Accepted values |
|---|---|---|
| Name (required) | Name, Player (Nome, Giocatore) | any text; quote it if it contains the separator (`"Smith, John"`) |
| Age (required) | Age (Età) | number |
| Position | Position, Pos (Ruolo) | FC codes: GK, CB, LB, RB, LWB, RWB, CDM, CM, CAM, LM, RM, LW, RW, ST, CF; Italian codes (POR, DC, CDC, ATT…) are converted |
| Alternative positions | Alternative positions, Alt (Ruoli alternativi) | list separated by commas, slashes or spaces |
| OVR, Potential | OVR, Overall / Potential, Pot | number |
| Nationality | Nationality, Nation, Nat (Nazionalità) | three-letter code (ENG, SCO, WAL, NIR, IRL count as home nations) |
| Weekly wage, Market value | Wage / Value, Market value (Ingaggio / Valore) | `6500`, `£6,500`, `5k`, `£1.2M` |
| Contract | Contract, Contract until (Contratto, Scadenza) | the last year found: `2029`, `30/06/2029` |
| Height | Height (Altezza) | `188` or `1.88` |
| Foot | Foot, Preferred foot (Piede) | Right/Left (Destro/Sinistro) |
| Attributes | the attribute's FC name, e.g. Sprint Speed, Short Passing, Finishing (Italian names work too) | number; saved as the player's key attributes |

Separator: semicolon, comma or tab (detected from the first row). Files saved by Excel (with BOM) work.

## Re-importing

Players already in the squad are matched by name. With **Update players already in the squad** checked (default) only the fields present in the file are updated — OVR, wage, attributes… — and nothing the file leaves out is blanked; attributes are merged. Unchecked, those rows are skipped. Useful at the start of each season to refresh OVRs.

## From screenshots with ChatGPT

Copy the instructions from the import window (**Copy the instructions for ChatGPT**), paste them into ChatGPT together with the FC 26 screenshots, and import the CSV it returns. Always check the preview: one misread OVR skews every calculation.

Planned: the app will read the screenshots itself (see the roadmap).
