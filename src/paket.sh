#!/bin/bash
# Baut kartenwerkstatt_<version>_all.deb
set -e; V=${1:-1.2.0}; P=$(mktemp -d); chmod 755 $P; S=$P/usr/share
mkdir -p $P/DEBIAN $P/usr/bin $S/kartenwerkstatt/ui $S/applications $S/icons/hicolor/scalable/apps $S/doc/kartenwerkstatt
install -m755 src/kartenwerkstatt.py $P/usr/bin/kartenwerkstatt
cp ui/index.html ui/app.css ui/app.js ui/daten.js ui/Plex-*.ttf $S/kartenwerkstatt/ui/
cat > $S/icons/hicolor/scalable/apps/kartenwerkstatt.svg <<'I'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect x="34" y="16" width="70" height="92" rx="9" fill="#7a35a0" transform="rotate(9 69 62)"/><rect x="24" y="20" width="70" height="92" rx="9" fill="#0b5cad"/><rect x="24" y="20" width="70" height="38" rx="9" fill="#08447f"/><path d="M34 74h50M34 86h50M34 98h30" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M50 40l7 7 13-14" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
I
cat > $S/applications/de.kartenwerkstatt.App.desktop <<'I'
[Desktop Entry]
Type=Application
Name=Kartenwerkstatt
Comment=Kartensets gestalten und druckfertig ausgeben
Exec=kartenwerkstatt %f
Icon=kartenwerkstatt
Categories=Graphics;Publishing;
MimeType=application/json;
StartupWMClass=kartenwerkstatt
I
{ echo "Kartenwerkstatt nutzt: Tabler Icons (MIT), IBM Plex Sans (SIL OFL 1.1), pdf-lib und fontkit (MIT)."; echo; cat node_modules/@tabler/icons/LICENSE; echo; cat node_modules/@fontsource/ibm-plex-sans/LICENSE; echo; cat node_modules/pdf-lib/LICENSE.md; } > $S/doc/kartenwerkstatt/copyright
cat > $P/DEBIAN/control <<I
Package: kartenwerkstatt
Version: $V
Architecture: all
Maintainer: Kartenwerkstatt <kartenwerkstatt@localhost>
Section: graphics
Priority: optional
Installed-Size: $(du -sk $P/usr | cut -f1)
Depends: python3, python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1
Description: Kartensets gestalten und druckfertig ausgeben
 Editor für Kartensets mit Vorschau, Icon-Auswahl, Prüfung,
 Druck-PDF mit Beschnitt in CMYK und A4-Bögen für den eigenen Drucker.
I
find $P -type d -exec chmod 755 {} +; find $P -type f ! -path '*/usr/bin/*' -exec chmod 644 {} +
dpkg-deb --root-owner-group -b $P dist/kartenwerkstatt_${V}_all.deb >/dev/null; rm -rf $P; ls -la dist/*.deb
