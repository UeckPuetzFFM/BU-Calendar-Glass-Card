# BU Calendar Glass Card

Erste Entwicklungsfassung (v1.0.0) einer Home-Assistant-Lovelace-Karte.

## Funktionen
- Wochen-, Monats- und Jahresübersicht
- Tagesauswahl mit Terminliste
- Drei Kalender mit individuell einstellbaren Farben
- Visueller Card Editor
- Glasoptik / responsive Darstellung

## Installation zum Testen
1. Lege `bu-calendar-glass-card.js` in deinem Home-Assistant-Verzeichnis unter `config/www/` ab.
2. Öffne **Einstellungen → Dashboards → Ressourcen**.
3. Füge `/local/bu-calendar-glass-card.js` als Ressource vom Typ **JavaScript-Modul** hinzu.
4. Füge die Karte über „Manuell“ hinzu oder verwende:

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

## Hinweise zu v1.0.0
- Die Karte liest Termine über die Home-Assistant-WebSocket-Aktion `calendar/list_events`.
- Es handelt sich um eine erste Testversion, noch nicht um eine HACS-Veröffentlichung.
- Kalendertermine werden beim Laden und anschließend entsprechend dem eingestellten Aktualisierungsintervall abgerufen.
