# BU Calendar Glass Card — v1.0.2

Fehlerkorrektur für das Laden von Terminen.

## Änderung
Die Karte ruft Termine jetzt über Home Assistants Kalender-REST-Endpunkt `/api/calendars/<entity_id>?start=...&end=...` ab und normalisiert sowohl Ganztags- als auch Uhrzeit-Termine. Die vorherige Fassung verwendete eine nicht passende WebSocket-Anfrage.

## Aktualisierung
1. Ersetze `bu-calendar-glass-card.js` in `/config/www/` durch die Datei aus diesem ZIP.
2. Der Ressourcen-Eintrag bleibt `/local/bu-calendar-glass-card.js` (JavaScript-Modul).
3. Browser hart neu laden: `Cmd` + `Shift` + `R`.
4. Dashboard erneut öffnen und auf Termine prüfen.

## Konfiguration
```yaml
type: custom:bu-calendar-glass-card
name: BU Calendar
default_view: week
week_start: monday
refresh_interval: 5
calendars:
  - entity: calendar.familie_ueckert
    name: Familie ueckert
    color: "#3988ff"
  - entity: calendar.feiertage_in_deutschland
    name: Feiertage
    color: "#35c979"
  - entity: calendar.geburtstage
    name: Geburtstage
    color: "#a76bff"
```

Dies bleibt eine Testversion. Bitte nach dem Update die Browser-Konsole und Home-Assistant-Protokolle prüfen, falls weiterhin keine Termine erscheinen.
