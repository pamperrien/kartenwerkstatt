mkdir -p dist
python3 src/daten.py && node_modules/.bin/esbuild src/app.js --bundle --minify --target=safari16 --outfile=ui/app.js --log-level=error && bash src/paket.sh
