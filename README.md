# BU Calendar Glass Card — v1.0.1

Korrektur der ersten Version: Home Assistant kann den visuellen Editor jetzt über `getConfigElement()` erkennen.

## Installation / Aktualisierung
1. Ersetze die bisherige Datei `bu-calendar-glass-card.js` in `/config/www/` durch die Datei aus diesem ZIP.
2. Prüfe unter **Einstellungen → Dashboards → Ressourcen**, dass `/local/bu-calendar-glass-card.js` als **JavaScript-Modul** eingetragen ist.
3. Lade Home Assistant im Browser mit einem vollständigen Neuladen neu (Mac: `Cmd` + `Shift` + `R`).
4. Öffne die Karte im Dashboard-Editor. Der visuelle Editor sollte nun verfügbar sein.

## Beispielkonfiguration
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

Hinweis: Dies ist weiterhin eine Testversion. Vor einer HACS-Veröffentlichung sollten die Kalender-WebSocket-Abfragen und Editor-Funktionen noch auf der konkreten Home Assistant-Version getestet werden.
