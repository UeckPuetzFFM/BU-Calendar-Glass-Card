# BU Calendar Glass Card — v1.0.3

## Fehlerkorrektur
- Ganztagsdaten (`YYYY-MM-DD`) werden als lokale Kalenderdaten interpretiert und nicht mehr als UTC-Zeitstempel.
- Das exklusive Enddatum von Ganztagsterminen wird korrekt behandelt. Ein Termin vom 24. bis 25. Dezember erscheint damit nur am 24. Dezember.
- Zeitgebundene Termine behalten ihre Zeitstempel-Behandlung.

## Installation
1. `bu-calendar-glass-card.js` in `/config/www/` ersetzen.
2. Ressourcen-Eintrag unverändert lassen (`/local/bu-calendar-glass-card.js`, JavaScript-Modul).
3. Browser mit `Cmd` + `Shift` + `R` neu laden.
4. Dashboard erneut öffnen.
