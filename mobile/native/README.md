# Plugins nativos do Android (reservado)

Pasta ainda **sem uso**: o `patch-android.mjs` não copia nada daqui e o build ignora este diretório.

Quando houver um plugin nativo (por exemplo, download com cancelamento), o arquivo `.java` ou `.kt` fica aqui e o `patch-android.mjs` o copia para `mobile/android/app/src/main/java/com/sukytube/...` depois do `cap add android`. Veja `docs/ARQUITETURA.md`.
