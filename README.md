# Kartenwerkstatt 1.2

**Installieren** (Ubuntu/Debian): im Terminal in diesem Ordner

    sudo apt install ./kartenwerkstatt_1.2.0_all.deb

Danach „Kartenwerkstatt“ im Anwendungsmenü starten. Es öffnet sich die Startseite mit deinen Entwürfen. Eine vorhandene Datei wie `Kartenset_V02.json` holst du mit „Datei importieren“ als Kopie herein.
Entfernen: `sudo apt remove kartenwerkstatt`

- **Texte übernehmen** lädt eine neue Textfassung und behält Farben, Icons und Gestaltung.
- **Kartennummern** dienen im Programm zum Sortieren und werden nicht gedruckt (einschaltbar unter „Kartenset“). Verweise wie „Karte F3“ erscheinen im Druck als Kartentitel.
- **Prüfen** meldet zu lange Texte, doppelte Nummern, fehlende Zeichen und Verweise auf Karten, die es nicht gibt.
- **Druck-PDF** ist für die Druckerei nach den PeterPrint-Vorgaben für Kartensets: PDF/X-1a:2001, CMYK, 3 mm Beschnitt, höchstens 250 % Farbauftrag, Vorder- und Rückseite im Wechsel. PeterPrint nimmt Sets mit 4 bis 350 Karten an.
- **A4-Probedruck** ist für den eigenen Drucker (Schnittmarken, Rückseiten gespiegelt).
- **Entwürfe** werden automatisch gespeichert und liegen als einzelne Dateien im Ordner `Kartenwerkstatt` in deinen Dokumenten.
- **Frühere Fassungen** entstehen beim Öffnen und beim Bearbeiten höchstens alle 10 Minuten, je Entwurf bis zu 30. Eine frühere Fassung öffnet sich als eigener Entwurf.
- **Löschen** verschiebt einen Entwurf in den Papierkorb.

Lizenzen: Tabler Icons (MIT), IBM Plex Sans (OFL 1.1), pdf-lib und fontkit (MIT).
