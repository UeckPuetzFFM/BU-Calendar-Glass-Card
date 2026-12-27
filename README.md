# BU Calendar Glass Card — v1.0.4

## Fehlerkorrektur
In v1.0.3 waren die regulären Ausdrücke für reine Datumswerte versehentlich doppelt maskiert. Dadurch wurde `YYYY-MM-DD` nicht als Ganztagsdatum erkannt und das exklusive Enddatum nicht korrekt verarbeitet. In v1.0.4 ist diese Erkennung korrigiert.

## Aktualisierung
1. Ersetze `bu-calendar-glass-card.js` in `/config/www/`.
2. Ressourcen-Eintrag unverändert lassen.
3. Browser mit `Cmd` + `Shift` + `R` neu laden.
4. Kalender prüfen: Ein eintägiger Ganztagstermin sollte nur am Startdatum erscheinen.
