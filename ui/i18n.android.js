/* Inside the Android app some sentences of i18n.js would be wrong ("on your PC",
   "press Ctrl+Enter"): this file replaces those, adds the ones for what only the
   phone has, and swaps the guide. On the desktop it does nothing. */

"use strict";

if (document.documentElement.dataset.platform === "android") {
  const strings = {
    it: {
      "brand.tag": "YouTube in MP3, sul tuo telefono",
      "runtime.missing.title": "ffmpeg non trovato: la conversione in MP3 non può funzionare. Reinstalla l'app.",
      "settings.subtitle": "Restano su questo telefono.",
      "composer.paste": "Incolla",
      "foot.save": "Salva sul telefono",
      "foot.open": "Cambia cartella: {path}",
      "foot.telegram_only": "Solo su Telegram",
      "queue.empty.telegram": "Nessun download. I brani vanno solo su Telegram.",
      "save_local.on": "I brani vengono salvati anche sul telefono.",
      "save_local.off": "I brani vanno solo su Telegram.",
      "settings.zoom": "Zoom",
      "settings.save_local": "Salva i brani sul telefono",
      "settings.save_local.hint": "Se lo spegni, i brani vanno solo su Telegram: l'app li cancella dal telefono appena inviati.",
      "settings.output.choose": "Cambia cartella",
      "settings.output.reset": "Usa Music/VibeDrop",
      "settings.cookies.off": "Facoltativo: serve solo per i video che chiedono un accesso o hanno limiti di età.",
      "settings.cookies.on": "Importato: viene usato per i video che chiedono un accesso o hanno limiti di età.",
      "settings.cookies.choose": "Importa",
      "settings.cookies.remove": "Rimuovi",
      "settings.cookies.removed": "cookies.txt rimosso.",
      "app.notice.text": "Hai la {current}, su GitHub c'è la {latest}. Scarica l'APK e installalo sopra questo: impostazioni, appunti e coda restano dove sono.",
      "browse.start.tag": "Scorciatoie e ricerche, senza aprire il browser.",
      "browse.peek": "Guarda un pezzo di {title}",
    },
    en: {
      "brand.tag": "YouTube to MP3, on your phone",
      "runtime.missing.title": "ffmpeg not found: MP3 conversion cannot work. Reinstall the app.",
      "settings.subtitle": "They stay on this phone.",
      "composer.paste": "Paste",
      "foot.save": "Save on phone",
      "foot.open": "Change folder: {path}",
      "foot.telegram_only": "Telegram only",
      "queue.empty.telegram": "No downloads yet. Songs go to Telegram only.",
      "save_local.on": "Songs are saved on the phone too.",
      "save_local.off": "Songs go to Telegram only.",
      "settings.zoom": "Zoom",
      "settings.save_local": "Save songs on this phone",
      "settings.save_local.hint": "Turn it off and songs go to Telegram only: the app deletes them from the phone as soon as they are sent.",
      "settings.output.choose": "Change folder",
      "settings.output.reset": "Use Music/VibeDrop",
      "settings.cookies.off": "Optional: only needed for videos that ask you to sign in or have an age limit.",
      "settings.cookies.on": "Imported: used for videos that ask you to sign in or have an age limit.",
      "settings.cookies.choose": "Import",
      "settings.cookies.remove": "Remove",
      "settings.cookies.removed": "cookies.txt removed.",
      "app.notice.text": "You have {current}; GitHub has {latest}. Download the APK and install it over this one: settings, notes and queue stay where they are.",
      "browse.start.tag": "Shortcuts and searches, without opening a browser.",
      "browse.peek": "Watch a bit of {title}",
    },
    es: {
      "brand.tag": "YouTube a MP3, en tu teléfono",
      "runtime.missing.title": "ffmpeg no encontrado: la conversión a MP3 no puede funcionar. Reinstala la app.",
      "settings.subtitle": "Se quedan en este teléfono.",
      "composer.paste": "Pegar",
      "foot.save": "Guardar en el teléfono",
      "foot.open": "Cambiar carpeta: {path}",
      "foot.telegram_only": "Solo en Telegram",
      "queue.empty.telegram": "Ninguna descarga. Las canciones van solo a Telegram.",
      "save_local.on": "Las canciones también se guardan en el teléfono.",
      "save_local.off": "Las canciones van solo a Telegram.",
      "settings.zoom": "Zoom",
      "settings.save_local": "Guardar las canciones en el teléfono",
      "settings.save_local.hint": "Si lo desactivas, las canciones van solo a Telegram: la app las borra del teléfono en cuanto se envían.",
      "settings.output.choose": "Cambiar carpeta",
      "settings.output.reset": "Usar Music/VibeDrop",
      "settings.cookies.off": "Opcional: solo hace falta para los vídeos que piden iniciar sesión o tienen límite de edad.",
      "settings.cookies.on": "Importado: se usa para los vídeos que piden iniciar sesión o tienen límite de edad.",
      "settings.cookies.choose": "Importar",
      "settings.cookies.remove": "Quitar",
      "settings.cookies.removed": "cookies.txt eliminado.",
      "app.notice.text": "Tienes la {current} y en GitHub está la {latest}. Descarga el APK e instálalo encima de este: ajustes, notas y cola se quedan donde están.",
      "browse.start.tag": "Atajos y búsquedas, sin abrir el navegador.",
      "browse.peek": "Mira un trozo de {title}",
    },
  };

  for (const [lang, table] of Object.entries(strings)) {
    Object.assign(window.UI_STRINGS[lang], table);
  }

  window.GUIDE_STEPS = {
    it: [
      {
        label: "Benvenuto",
        title: "Benvenuto in VibeDrop",
        blocks: [
          { type: "welcome", name: "VibeDrop" },
          { type: "p", text: "Questa è la schermata iniziale dell'app. VibeDrop usa il tema che hai scelto e conserva questa preferenza sul telefono." },
        ],
      },
      {
        label: "In breve",
        title: "Da un link alla tua musica",
        blocks: [
          { type: "p", text: "VibeDrop prende l'audio di un video YouTube, lo converte in MP3 e lo salva sul telefono. Se vuoi, lo manda anche nella tua chat Telegram, con un bot tutto tuo." },
          { type: "p", text: "Non serve un account e non passa da nessun cloud: tutto il lavoro lo fa il telefono, e il token del bot non lascia mai questo dispositivo." },
          { type: "note", text: "Solo per uso personale: scarica audio che hai il diritto di usare." },
        ],
      },
      {
        label: "Estrarre la musica",
        title: "Da YouTube al file MP3",
        blocks: [
          { type: "steps", items: [
            "Apri YouTube, scegli il video e premi Condividi → Copia link. Vanno bene anche gli Shorts.",
            "Torna qui e premi Incolla. Puoi aggiungere più link, uno per riga.",
            "Premi Scarica. La coda lavora un video alla volta, e continua anche se esci dall'app.",
            "Quando la riga dice Fatto, premi Ascolta per sentire il brano o Apri per vedere la cartella.",
          ] },
          { type: "note", text: "Se un video non parte, il motivo compare sotto il titolo: video privato, età minima, oppure yt-dlp da aggiornare." },
        ],
      },
      {
        label: "Cercare da qui",
        title: "Il browser dentro VibeDrop",
        blocks: [
          { type: "p", text: "Il pulsante Cerca, in alto, apre un piccolo browser dentro l'app: scorciatoie, una barra in basso che cerca e apre indirizzi, e i risultati di YouTube con la copertina, la durata e il canale." },
          { type: "steps", items: [
            "Tocca Cerca e scrivi il titolo di un brano. Mentre scrivi compaiono i suggerimenti di YouTube.",
            "Hai già copiato un link? Tocca Incolla e vai, nella barra in basso.",
            "I due pulsanti in alto scelgono dove cercare: Video su YouTube, Musica su YouTube Music.",
            "La freccia in giù accanto a un risultato lo mette in coda; la copertina lo fa vedere prima di scaricarlo.",
            "Un link di playlist apre tutta la raccolta, e Scarica tutti la mette in coda in un colpo solo.",
          ] },
          { type: "note", text: "Le scorciatoie si aggiungono con +, si rinominano con i tre puntini e si spostano trascinandole. Restano su questo telefono." },
        ],
      },
      {
        label: "Creare il bot",
        title: "Un bot Telegram tutto tuo",
        blocks: [
          { type: "p", text: "Il bot è il postino che porta gli MP3 nella tua chat Telegram. Si crea in un minuto, gratis, dalla chat con BotFather." },
          { type: "steps", items: [
            "Apri Telegram e cerca @BotFather: è quello con la spunta blu.",
            "Premi Avvia, poi scrivi /newbot e invialo.",
            "Scegli un nome qualsiasi (per esempio La mia musica) e poi un username che finisca in bot, per esempio la_mia_musica_bot.",
            "BotFather risponde con la riga Use this token to access the HTTP API: il codice subito sotto è il token. Tocca il codice per copiarlo e non condividerlo con nessuno.",
          ] },
          { type: "h", text: "Dove ritrovo il token?" },
          { type: "p", text: "Vive nella chat con BotFather. Apri quella chat, scrivi /mybots, scegli il tuo bot e premi API Token. Puoi ricopiarlo da lì in qualsiasi momento." },
        ],
      },
      {
        label: "Collegare l'app",
        title: "Il token dentro l'app",
        blocks: [
          { type: "steps", items: [
            "Apri il tuo nuovo bot in Telegram, premi Avvia e scrivigli un messaggio qualsiasi.",
            "Qui apri le Impostazioni, in alto a destra, e incolla il token nel campo Token del bot Telegram.",
            "Premi Trova chat id: l'app legge la chat da cui hai scritto e compila il numero da sola.",
            "Premi Verifica collegamento: deve arrivarti un messaggio di prova su Telegram.",
            "Premi Salva: da quel momento ogni MP3 viene inviato automaticamente su Telegram.",
          ] },
          { type: "h", text: "Solo su Telegram, senza occupare spazio" },
          { type: "p", text: "Spegni Salva sul telefono, in basso: i brani vengono inviati su Telegram e cancellati subito dal telefono." },
          { type: "note", text: "Un bot può inviare file fino a 50 MB, circa 35 minuti a 192 kbps. Per i brani più lunghi lascia acceso Salva sul telefono." },
        ],
      },
      {
        label: "Gli appunti",
        title: "Il foglio degli appunti",
        blocks: [
          { type: "p", text: "Sotto la coda c'è un foglio personale, salvato solo su questo telefono. È il posto giusto per i brani che non vuoi dimenticare prima di scaricarli." },
          { type: "steps", items: [
            "Scrivi il titolo e, se vuoi, qualche parola in più.",
            "Premi Aggiungi.",
            "Dopo aver scaricato un brano, elimina la sua nota.",
            "Pulisci svuota tutto il foglio, con una seconda conferma.",
          ] },
          { type: "note", text: "Le note restano anche se chiudi l'app. Non vengono mai inviate a nessuno." },
        ],
      },
      {
        label: "Se qualcosa non va",
        title: "Quando YouTube cambia",
        blocks: [
          { type: "p", text: "YouTube cambia le sue pagine spesso: la spia tipica è un video che ieri funzionava e oggi dà errore, oppure un messaggio di download impossibile." },
          { type: "p", text: "All'avvio l'app controlla yt-dlp, il motore che legge YouTube. Se è vecchio compare una nota in alto: premi Aggiorna e l'app scarica la versione nuova da sola." },
          { type: "note", text: "Aggiorna mentre la coda è ferma. Un download già in corso finisce con la versione con cui è iniziato." },
        ],
      },
    ],

    en: [
      {
        label: "Welcome",
        title: "Welcome to VibeDrop",
        blocks: [
          { type: "welcome", name: "VibeDrop" },
          { type: "p", text: "This is the app's opening screen. VibeDrop follows your selected theme and keeps that preference on this phone." },
        ],
      },
      {
        label: "In short",
        title: "From a link to your music",
        blocks: [
          { type: "p", text: "VibeDrop takes the audio from a YouTube video, converts it to MP3 and saves it on your phone. If you want, it also sends it to your Telegram chat, through a bot of your own." },
          { type: "p", text: "No account and no cloud in between: the phone does all the work, and the bot token never leaves this device." },
          { type: "note", text: "Personal use only: download audio you have the right to use." },
        ],
      },
      {
        label: "Extract the music",
        title: "From YouTube to an MP3 file",
        blocks: [
          { type: "steps", items: [
            "Open YouTube, pick the video and press Share → Copy link. Shorts work too.",
            "Come back here and press Paste. You can add more than one link, one per line.",
            "Press Download. The queue handles one video at a time, and goes on if you leave the app.",
            "When the row says Done, press Listen to play the song or Open to see the folder.",
          ] },
          { type: "note", text: "If a video does not start, the reason appears under the title: private video, age limit, or yt-dlp to update." },
        ],
      },
      {
        label: "Browse from here",
        title: "The browser inside VibeDrop",
        blocks: [
          { type: "p", text: "The Browse button at the top opens a small browser inside the app: shortcuts, a bar at the bottom that searches and opens addresses, and YouTube's results with their thumbnail, length and channel." },
          { type: "steps", items: [
            "Tap Browse and type the name of a song. YouTube's own suggestions appear as you type.",
            "Already copied a link? Tap Paste and go, in the bar at the bottom.",
            "The two buttons at the top choose where to look: Video on YouTube, Music on YouTube Music.",
            "The down arrow beside a result puts it in the queue; the thumbnail plays it first, if you want to be sure.",
            "A playlist link opens the whole collection, and Download all queues it in one go.",
          ] },
          { type: "note", text: "Shortcuts are added with +, renamed from the three dots and moved by dragging them. They stay on this phone." },
        ],
      },
      {
        label: "Create the bot",
        title: "A Telegram bot of your own",
        blocks: [
          { type: "p", text: "The bot is the postman that brings the MP3s to your Telegram chat. It takes a minute, for free, in the chat with BotFather." },
          { type: "steps", items: [
            "Open Telegram and search for @BotFather: it is the one with the blue tick.",
            "Press Start, then type /newbot and send it.",
            "Choose any name (for example My music) and then a username ending in bot, for example my_own_music_bot.",
            "BotFather replies with the line Use this token to access the HTTP API: the code right below it is the token. Tap the code to copy it, and do not share it with anyone.",
          ] },
          { type: "h", text: "Where do I find the token again?" },
          { type: "p", text: "It lives in the chat with BotFather. Open that chat, type /mybots, choose your bot and press API Token. You can copy it again from there at any time." },
        ],
      },
      {
        label: "Connect the app",
        title: "The token inside the app",
        blocks: [
          { type: "steps", items: [
            "Open your new bot in Telegram, press Start and send it any message.",
            "Here open Settings, at the top right, and paste the token into the Telegram bot token field.",
            "Press Find chat id: the app reads the chat you wrote from and fills in the number by itself.",
            "Press Test connection: a test message should arrive on Telegram.",
            "Press Save: from then on every MP3 is sent automatically to Telegram.",
          ] },
          { type: "h", text: "Telegram only, without using up space" },
          { type: "p", text: "Turn off Save on phone, at the bottom: songs are sent to Telegram and deleted from the phone right away." },
          { type: "note", text: "A bot can send files up to 50 MB, about 35 minutes at 192 kbps. For anything longer, leave Save on phone turned on." },
        ],
      },
      {
        label: "The notes",
        title: "The notes sheet",
        blocks: [
          { type: "p", text: "Under the queue there is a personal sheet, saved only on this phone. It is the right place for the tracks you do not want to forget before downloading them." },
          { type: "steps", items: [
            "Write the title and, if you like, a few more words.",
            "Press Add.",
            "After downloading a track, delete its note.",
            "Clear empties the whole sheet, with a second confirmation.",
          ] },
          { type: "note", text: "Notes stay even if you close the app. They are never sent to anyone." },
        ],
      },
      {
        label: "If something breaks",
        title: "When YouTube changes",
        blocks: [
          { type: "p", text: "YouTube changes its pages often: the usual sign is a video that worked yesterday and fails today, or a message saying the download is impossible." },
          { type: "p", text: "At startup the app checks yt-dlp, the engine that reads YouTube. If it is old, a notice appears at the top: press Update and the app downloads the new version by itself." },
          { type: "note", text: "Update while the queue is idle. A download already running finishes with the version it started with." },
        ],
      },
    ],

    es: [
      {
        label: "Bienvenida",
        title: "Bienvenido a VibeDrop",
        blocks: [
          { type: "welcome", name: "VibeDrop" },
          { type: "p", text: "Esta es la pantalla inicial de la app. VibeDrop usa el tema que elegiste y guarda esa preferencia en el teléfono." },
        ],
      },
      {
        label: "En breve",
        title: "De un enlace a tu música",
        blocks: [
          { type: "p", text: "VibeDrop toma el audio de un vídeo de YouTube, lo convierte a MP3 y lo guarda en el teléfono. Si quieres, también lo envía a tu chat de Telegram, con un bot solo para ti." },
          { type: "p", text: "No hace falta cuenta y no pasa por ninguna nube: todo el trabajo lo hace el teléfono, y el token del bot nunca sale de este dispositivo." },
          { type: "note", text: "Solo para uso personal: descarga audio que tengas derecho a usar." },
        ],
      },
      {
        label: "Extraer la música",
        title: "De YouTube al archivo MP3",
        blocks: [
          { type: "steps", items: [
            "Abre YouTube, elige el vídeo y pulsa Compartir → Copiar enlace. También valen los Shorts.",
            "Vuelve aquí y pulsa Pegar. Puedes añadir más de un enlace, uno por línea.",
            "Pulsa Descargar. La cola trabaja con un vídeo a la vez y sigue aunque salgas de la app.",
            "Cuando la fila diga Hecho, pulsa Escuchar para oír la canción o Abrir para ver la carpeta.",
          ] },
          { type: "note", text: "Si un vídeo no arranca, el motivo aparece bajo el título: vídeo privado, límite de edad o yt-dlp que actualizar." },
        ],
      },
      {
        label: "Buscar desde aquí",
        title: "El navegador dentro de VibeDrop",
        blocks: [
          { type: "p", text: "El botón Buscar, arriba, abre un pequeño navegador dentro de la app: atajos, una barra abajo que busca y abre direcciones, y los resultados de YouTube con su carátula, duración y canal." },
          { type: "steps", items: [
            "Toca Buscar y escribe el título de una canción. Mientras escribes aparecen las sugerencias de YouTube.",
            "¿Ya has copiado un enlace? Toca Pegar e ir, en la barra de abajo.",
            "Los dos botones de arriba eligen dónde buscar: Vídeo en YouTube, Música en YouTube Music.",
            "La flecha hacia abajo junto a un resultado lo pone en la cola; la carátula lo reproduce antes de descargarlo.",
            "Un enlace de lista abre la colección entera, y Descargar todo la pone en cola de una vez.",
          ] },
          { type: "note", text: "Los atajos se añaden con +, se renombran desde los tres puntos y se mueven arrastrándolos. Se quedan en este teléfono." },
        ],
      },
      {
        label: "Crear el bot",
        title: "Un bot de Telegram solo para ti",
        blocks: [
          { type: "p", text: "El bot es el cartero que lleva los MP3 a tu chat de Telegram. Se crea en un minuto, gratis, desde el chat con BotFather." },
          { type: "steps", items: [
            "Abre Telegram y busca @BotFather: es el que tiene la marca azul.",
            "Pulsa Iniciar, escribe /newbot y envíalo.",
            "Elige un nombre cualquiera (por ejemplo Mi música) y luego un usuario que termine en bot, por ejemplo mi_propia_musica_bot.",
            "BotFather responde con la línea Use this token to access the HTTP API: el código justo debajo es el token. Toca el código para copiarlo y no lo compartas con nadie.",
          ] },
          { type: "h", text: "¿Dónde vuelvo a encontrar el token?" },
          { type: "p", text: "Vive en el chat con BotFather. Abre ese chat, escribe /mybots, elige tu bot y pulsa API Token. Puedes volver a copiarlo desde ahí cuando quieras." },
        ],
      },
      {
        label: "Conectar la app",
        title: "El token dentro de la app",
        blocks: [
          { type: "steps", items: [
            "Abre tu nuevo bot en Telegram, pulsa Iniciar y envíale un mensaje cualquiera.",
            "Aquí abre los Ajustes, arriba a la derecha, y pega el token en el campo Token del bot de Telegram.",
            "Pulsa Buscar chat id: la app lee el chat desde el que escribiste y rellena el número sola.",
            "Pulsa Verificar conexión: debe llegarte un mensaje de prueba a Telegram.",
            "Pulsa Guardar: desde ese momento cada MP3 se envía automáticamente a Telegram.",
          ] },
          { type: "h", text: "Solo en Telegram, sin ocupar espacio" },
          { type: "p", text: "Desactiva Guardar en el teléfono, abajo: las canciones se envían a Telegram y se borran enseguida del teléfono." },
          { type: "note", text: "Un bot puede enviar archivos de hasta 50 MB, unos 35 minutos a 192 kbps. Para algo más largo, deja activado Guardar en el teléfono." },
        ],
      },
      {
        label: "Las notas",
        title: "La hoja de notas",
        blocks: [
          { type: "p", text: "Debajo de la cola hay una hoja personal, guardada solo en este teléfono. Es el sitio perfecto para las canciones que no quieres olvidar antes de descargarlas." },
          { type: "steps", items: [
            "Escribe el título y, si quieres, algunas palabras más.",
            "Pulsa Añadir.",
            "Cuando hayas descargado una canción, borra su nota.",
            "Limpiar vacía toda la hoja, con una segunda confirmación.",
          ] },
          { type: "note", text: "Las notas se quedan aunque cierres la app. Nunca se envían a nadie." },
        ],
      },
      {
        label: "Si algo falla",
        title: "Cuando YouTube cambia",
        blocks: [
          { type: "p", text: "YouTube cambia sus páginas a menudo: la señal típica es un vídeo que ayer funcionaba y hoy da error, o un mensaje de descarga imposible." },
          { type: "p", text: "Al arrancar, la app comprueba yt-dlp, el motor que lee YouTube. Si es viejo, aparece un aviso arriba: pulsa Actualizar y la app descarga la versión nueva sola." },
          { type: "note", text: "Actualiza con la cola parada. Una descarga ya en curso termina con la versión con la que empezó." },
        ],
      },
    ],
  };
}
