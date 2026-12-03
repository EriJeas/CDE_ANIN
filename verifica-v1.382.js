// Verificacion v1.382 (release v1.418). Ejecutar: node verifica-v1.382.js
// (LA PANTALLA INICIAL DEL PORTAL, REESTRUCTURADA. Erick (26/10/2026): los KPI y barras de las instantaneas se reemplazan por los graficos del
//  tablero del proyecto para TODOS los proyectos a la vez: la barra de seleccion de carpetas (ahora con proyecto y nube), las donas de estado de
//  revision (documentos y flujos), el grafico acumulado de incidencias con sus chips, y todos los de "Flujos de trabajo e incidencias" (donas,
//  RIBA, disciplina, plantillas, tipo, tipo de documento, matriz, creado por / asignado a, detalle). El servidor une los analisis guardados en
//  un reporte (/api/portal/__portafolio/forma-guardada, con cache y "igual"). Los proyectos van por tipologia como tarjetas en esa pantalla (la
//  lista de la izquierda se quita): clic = solo ese proyecto en todo; "Ver graficos de proyecto" abre su tablero de siempre y "<- Portafolio"
//  vuelve. Seleccion MULTIPLE de estados (y demas categorias) en los graficos del tablero. Lista de proyectos de respaldo si Autodesk no
//  responde. CAMBIAN EL SERVIDOR, reporte-forma.js Y EL PORTAL; token 485.)
// --- lo que sigue viene de la v1.381:
//
// Verificacion v1.381 (release v1.417). Ejecutar: node verifica-v1.381.js
// (EL PERMISO VIVO EN LAS LECTURAS LARGAS. IREN Sur: "esperé casi una hora y me apareció un mensaje... no había logrado extraer toda la data". El permiso de
//  Autodesk dura 60 minutos y "Actualizar analisis" seguia con el mismo: pasada la hora, cada carpeta que faltaba daba 401 y el analisis salia INCOMPLETO.
//  Ahora el permiso se renueva solo durante la lectura (tokenVivoSesion con el refresco de la sesion; tokenVivoInformes con la cuenta de los informes),
//  resuelto en apsFetch/apsEnvia (401 -> renovar y repetir una vez); un analisis que lleva mas de 30 minutos no se borra de la lista de trabajos. Y la
//  ACTUALIZACION PROGRAMADA ya no depende de la cuenta de los informes: "Guardar" / "Actualizar ahora" anotan la sesion del administrador y la corrida lee
//  con su cuenta (la ventana dice con cual). Barra del portal sin "Tomar instantanea ahora" ni "Pre portada" (la pre portada no se abre sola).
//  CAMBIAN EL SERVIDOR Y EL PORTAL; token 484.)
// --- lo que sigue viene de la v1.380:
//
// Verificacion v1.380 (release v1.416). Ejecutar: node verifica-v1.380.js
// (LA ACTUALIZACION AUTOMATICA DEL PORTAL. "Informes automaticos" del visor queda sin efecto hasta nuevo aviso (no se toca). En el portal, el boton
//  "Actualizacion automatica" (barra de arriba, administrador): encendida o no, dos horas del dia (hora del Peru), los proyectos a actualizar,
//  "Actualizar ahora los elegidos" y el estado; a cada hora corre "Actualizar analisis" de esos proyectos con la cuenta de los informes (la misma lectura
//  verificada con Forma), sin cruzarse con otra lectura. Y los miembros ya no ven "Tomar instantanea ahora", "Pre portada", "Compartir por enlace" ni
//  "Actualizar" (ni el servidor se lo permite); siguen viendo todos los proyectos. CAMBIAN EL SERVIDOR Y EL PORTAL; token 483.)
// --- lo que sigue viene de la v1.379:
//
// Verificacion v1.379 (release v1.415). Ejecutar: node verifica-v1.379.js
// (UN CLIC EN LA BARRA NUNCA EN SILENCIO. Erick: "Comparar versiones no hace nada" y "Verificar levantamiento" no aparecia en Componentes a usar. Las dos
//  "v1.413" (la de este chat y la de "Visor BIM con IA") usaban el MISMO token de cache 481: al desplegar la segunda, el navegador seguia con el
//  interfaz-nueva.js de la primera (los componentes nuevos no salian). Ahora el token es 482 (todas las paginas) y, si el archivo de un componente no
//  cargo en la pagina (cache vieja, script caido) o su ventana falla al abrir, el clic lo dice (Ctrl+F5 / consola) en vez de no hacer nada.)
// --- lo que sigue viene de la v1.378:
//
// Verificacion v1.378 (release v1.414: la supervision del chat "Visor BIM con IA" + la v1.413 de este chat, unidas). Ejecutar: node verifica-v1.378.js
// (SUPERVISION: las ideas 1, 2 y 4 de Erick (21/10/2026). 1. "VERIFICAR LEVANTAMIENTO" (barra izquierda, "Analisis desde modelos"): las incidencias del archivo abierto
//  con la VERSION en que se creo cada una (createdAtVersion) y su estado de Forma; cada version se compara con la abierta con "Comparar versiones" (el mismo modulo,
//  llamado tal cual) y el elemento de cada incidencia (por su objectId, su identificador o lo que cambio junto a su chincheta) da un veredicto: respondida sin cambio
//  en el modelo (alerta), respondida sin version nueva (alerta), respondida con cambio, abierta con o sin cambio, cerrada con o sin cambio, no verificable; y los
//  "cambios no solicitados" (lo que cambio sin que ninguna incidencia lo pidiera). Solo LEE incidencias; el resultado se guarda (data/levantamiento/<proyecto>.json) y
//  baja en Excel. 2. "SALA DE COORDINACION EN VIVO" (barra de arriba, "Sala en vivo"): quien presenta mueve camara, cortes, aislados, seleccion, filtros y modelos y los
//  demas lo siguen (eventos del servidor, EventSource; lo que se sincroniza es una Vista guardada); puntero; dictado (navegador o Whisper del visor); acuerdos con su
//  vista, captura, responsable y plazo ("Crear incidencia" abre el panel de siempre con el texto puesto); acta .doc (asistencia, acuerdos, resumen con IA, lo dictado)
//  guardada en data/salas/<codigo>.json. Visitantes solo si la sala lo admite, y solo siguen y senalan. 3. "FLUJOS HOSPITALARIOS" (barra izquierda): la red de
//  ambientes y puertas del modelo; rutas (peaton o camilla), matriz de distancias entre UPSS, relaciones exigidas (las guarda el administrador), flujos limpio/sucio
//  y distancia a la salida. Servidor: supervision-servidor.js, montado desde server.js antes del 404 de /api. Token de cache 481 en todas las paginas y en las baterias anteriores, como en cada version.)
// --- lo que sigue viene de la v1.376:
//
// Verificacion v1.376 (release v1.412). Ejecutar: node verifica-v1.376.js
// ("CREADO POR" Y "ASIGNADO A" CON EL NOMBRE DE QUIEN YA NO ESTA EN EL PROYECTO. En Sechura salian codigos (AU3JCFGEMT37YWFL, NASAMX2ASZYW, RH9FPJJX827J; 493835386,
//  493798945): el visor pedia la lista de miembros que la API da por defecto (activos y pendientes). Ahora tambien los RETIRADOS (filter[status]=deleted), que salen
//  "Nombre (eliminado)", y las empresas y funciones que Issues guarda por su numero (API de cuenta, con la cuenta del usuario o el permiso de la aplicacion). Lo que ni
//  asi tiene nombre se dice y el administrador se lo pone en el portal (boton junto al codigo). Y la "Curva de avance de incidencias" (y la "Curva S de diseno") se
//  ve en grande y filtra con un clic en una semana (o mes). CAMBIA EL SERVIDOR.)
// --- lo que sigue viene de la v1.375:
//
// Verificacion v1.375 (release v1.411). Ejecutar: node verifica-v1.375.js
// (QUE CUADRE CON FORMA. Sechura, actualizado a las 11:43: el visor 4.121 abiertas y 5.898 cerradas; Forma 4.114 y 5.917 (Borrador, Pendiente y En revision
//  cuadraban). La lectura de incidencias es de 100 en 100 durante minutos: si mientras tanto se crean o cierran incidencias, la lista se corre (se repiten
//  unas y no se leen otras) y lo cerrado despues de leido queda abierto. Ahora cada incidencia cuenta una vez (por su id) y, al terminar, el visor pregunta a
//  Forma cuantas hay en cada estado: el estado que no cuadra se relee y se corrige incidencia por incidencia, y el portal lo dice ("Verificado con Forma").
//  Boton "Comparar con Forma ahora" (administrador) y tablas "Creado por" y "Asignado a" (persona x estado) en "Flujos de trabajo e incidencias". CAMBIA EL SERVIDOR.)
// --- lo que sigue viene de la v1.374:
//
// Verificacion v1.374 (release v1.410). Ejecutar: node verifica-v1.374.js
// (LAS INCIDENCIAS CON EL ESTADO DE FORMA, UNO A UNO. En Mancora Forma daba 3.691 incidencias "Abierta" y el visor reportaba 3.747 "Abierto": sumaba las 56 en
//  BORRADOR (Erick lo confirmo en Forma). El visor juntaba "draft" con "open", "completed" con "closed" y el resto en "Pendiente", y varios lugares llamaban
//  "abiertas" a todo lo no cerrado. Ahora cada incidencia lleva el estado de Forma (Borrador, Abierto, Pendiente, En curso, En revision, Completada, No aprobada,
//  En disputa, Cerrado) y todo lo que dice "abiertas" es el "Abierta" de Forma: portafolio, informe PDF automatico, informe institucional y tablero; lo que es
//  todo lo no cerrado dice "sin cerrar". Las suprimidas no cuentan. CAMBIA EL SERVIDOR.)
// --- lo que sigue viene de la v1.373:
//
// Verificacion v1.373 (release v1.409). Ejecutar: node verifica-v1.373.js
// (TIPO DE DOCUMENTO Y AGRUPACION DE INCIDENCIAS, DENTRO DE "FLUJOS DE TRABAJO E INCIDENCIAS". Erick vio la pestaña "Relación de incidencias" de la v1.408 con Sechura: la PARTE I le
//  agrada, pero fuera las barras por especialidad "a quien impacta" y "quien la levanta" (es subjetivo indicar desde el portal quien debe levantarla), la matriz solo con las
//  especialidades y su cantidad, y fuera las cajas de pares de especialidades y de razones. La PARTE II pasa a ser una AGRUPACION de incidencias iguales o similares (de 500,
//  100 pueden ser el mismo problema dicho de distintas maneras por distintos especialistas): una tabla DESCRIPCION DE INCIDENCIA | ESPECIALIDAD 1 ... N. Todo va ahora dentro de
//  "Flujos de trabajo e incidencias" (ya no hay pestaña aparte) y es dinamico con todos sus graficos y tablas: tres dimensiones nuevas del tablero ("tipo de documento",
//  "especialidad", "grupo de incidencias") con los mismos filtros. Agrupacion por la descripcion (raices, sinonimos editables, TF-IDF, grupos por promedio de parecido que no
//  encadenan temas) y, en el mismo documento, por el mismo elemento o chinchetas cercanas.)
// --- lo que sigue viene de la v1.372:
//
// Verificacion v1.372 (release v1.408). Ejecutar: node verifica-v1.372.js
// ("RELACION DE INCIDENCIAS": pestaña nueva del reporte del portal (un proyecto -> "Estimacion de avance y estado de documentos" -> "Relación de incidencias").
//  PARTE I: las incidencias segun el TIPO DE DOCUMENTO (Modelos, Planos, Memorias, Informes, Cronograma... reconocido solo por extension, codigos del nombre o de la carpeta y
//  palabras, con REGLAS EDITABLES que el administrador guarda para todos) y, en cada tipo, las ESPECIALIDADES. PARTE II: quien la levanta (titulo "ANIN-...") -> a quien
//  impacta (Disciplina o, si no, el documento) y los GRUPOS de incidencias de personas distintas sobre lo mismo: mismo elemento, chinchetas cercanas o descripcion parecida
//  en la misma zona. El analisis guarda desde ahora el elemento y el punto de cada chincheta. Graficos que filtran con un clic y se agrandan; Excel; enlace compartido en
//  solo lectura.)
// --- lo que sigue viene de la v1.371:
//
// Verificacion v1.371 (release v1.407). Ejecutar: node verifica-v1.371.js
// (EL REEMPLAZO COMO CREADOR en "Traspasar incidencias (reemplazo)". Al traspasar las 252 incidencias de David Berly Cruz Tintaya a ANIN GERENCIA solo salio el aviso: Autodesk no deja cambiar el
//  creador de una incidencia que ya existe. Casilla nueva "Que el reemplazo quede como CREADOR": desde la cuenta de Autodesk del reemplazo se RECREAN a su nombre las ABIERTAS que creo quien se va
//  (con el motor de "Copiar incidencias desde otra nube" y la ruta de "Nueva incidencia"), la original se CIERRA con un comentario que cita la nueva y, si Forma no acepta todo, la original no se toca;
//  repetir no duplica. Ademas, el "Listo: ..." del traspaso ya no lo tapa la relectura de las incidencias.)
// --- lo que sigue viene de la v1.370:
//
// Verificacion v1.370 (release v1.406). Ejecutar: node verifica-v1.370.js
// (LA MEMORIA DEL SERVIDOR. Render cortaba la instancia de 512 MB ("Ran out of memory") despues de los informes automaticos de las 10:30 y 15:30, sin nadie conectado. La medicion con el servidor real, un Autodesk de mentira con una cartera grande y un GitHub de mentira, dentro de un limite de 512 MB como el de Render, lo reprodujo y encontro el paso: la SUBIDA AL RESPALDO de GitHub del analisis del portal de un proyecto grande (portal-forma/<proyecto>.json, decenas de MB), que armaba el cuerpo entero en memoria unas 14 veces el archivo (la lectura como JSON de la v1.403, el cifrado, el sobre como texto, su base64, el JSON de la peticion, la copia de fetch). Ahora los archivos de mas de 2 MB suben POR TROZOS (respaldo-github.js: subeGrande / cuerpoPorTrozos / pidePorTrozos), con el mismo contenido byte a byte y su Content-Length exacto, y la comprobacion del JSON entero se hace en la misma pasada, por trozos. Ademas: los informes anteriores se leen LIVIANOS (sin la lista de incidencias ni el historial de cada proyecto) en la corrida, el portal y la lista, y el delta se calcula con el ultimo informe ENTERO de cada proyecto; la actualizacion automatica del portal ya no relee entero cada analisis guardado (recuerda su proyecto y su nube), lee el anterior solo si lo nuevo salio incompleto y no arma el HTML que nadie mira; las caches del censo y del portafolio se sueltan a los 15 min (la del portafolio no se podaba nunca); el hilo de los indices se retira tras 10 min sin trabajo; y el servidor avisa en su registro, desde 380 MB, cuanta memoria usa y en que esta (/api/diag/memoria para el administrador).)
// --- lo que sigue viene de la v1.369:
//
// Verificacion v1.369 (release v1.405).
// (COMPARAR VERSIONES DE UN MODELO: la version abierta contra cualquier otra de sus versiones de Forma. Componente "Comparar versiones" (barra izquierda de la interfaz nueva, "Analisis desde modelos", aparece solo y encendido) y boton "Comparar con una version anterior..." en "Comparar modelos". La otra version se carga con la carga de siempre SOLO para comparar: no entra en la sesion guardada, ni en las vistas, ni en lo que se lleva a calidad; "Terminar" la quita (quitaModelos, sin preguntar). Cada elemento se reconoce por su identificador de Revit/IFC (externalId; el dbId cambia entre versiones), en un NWD por el Id de Revit del nombre y su archivo de origen, y si no, por geometria (emparejaCajas de Comparar modelos, que ahora puede anotar las parejas). Nuevo (verde), eliminado (rojo, de la version vieja), modificado (ambar: se movio, cambio de tamano por su caja con tolerancia y descontando un desplazamiento comun, o cambio algun parametro: antes -> ahora, sin lo interno, lo oculto, las referencias DbKey ni "Editado por") y sin cambios; cifras y graficos (por categoria y por parametro) que filtran la lista y el modelo y se agrandan; detalle; seleccion en el 3D; Excel (Resumen, Cambios, Parametros). Servidor: /api/versiones (con la sesion de Autodesk de quien pregunta; 403 al visitante). CAMBIA EL SERVIDOR. Mas la cadena v1.368 ... v1.7)
// --- lo que sigue viene de la v1.368:
// 
// (LOS VISITANTES SIN INTERFAZ ANTIGUA, SIN INFORMES AUTOMATICOS Y SIN MODO INMERSIVO; Y AL VOLVER A ENTRAR, EL VISOR SE REABRE EN LA INTERFAZ NUEVA. La interfaz la elegia la direccion (?interfaz=nueva) y sin ese dato se abria la ANTIGUA: a ella llevaban la vuelta del inicio de sesion de Autodesk ("/"), "Volver al visor", "Ver solicitudes" y los marcadores, asi que al volver a entrar el modelo se reabria en la antigua. Ahora el servidor abre la pagina del visor en la NUEVA salvo que se pida la antigua a proposito (?interfaz=antigua, el boton "Interfaz antigua" de Opciones), y al visitante nunca: en Opciones el boton le queda inactivo y cualquier direccion del visor (escrita de cualquier forma) se le abre en la nueva. Modo inmersivo: boton inactivo para el visitante, su pagina del visor sin la etiqueta que lo carga, su codigo vacio si lo pide a mano (no-store) y 403 en lo que lee. Informes automaticos: boton inactivo y ahora apagado a la vista; 403 tambien en sus interferencias programadas; las vistas de un visitante no son tareas de los informes. De paso: la pagina del visor y quien-eres/token no se guardan en el navegador (al volver "Atras" en un equipo compartido salia la del anterior), el administrador que entra tras un visitante deja de serlo, y las rutas escritas de otra forma (/js//app.js, /%61vance.html) ya no saltan la marca de agua ni el veto. CAMBIA EL SERVIDOR. Mas la cadena v1.367 ... v1.7)
// --- lo que sigue viene de la v1.367:
// (PORTAL DE PROYECTOS, "Flujos de trabajo e incidencias": al costado de cada descripcion del cuadro "Descripcion de las incidencias" (cada GRUPO de incidencias con la misma descripcion), un checklist Especialidad / Otra Esp. diseno / BIM, con el total de cada opcion (incidencias y descripciones) y lo que falta clasificar; un clic en un total deja ver solo esas descripciones; el cuadro muestra TODAS las descripciones (antes 200). Se GUARDA EN EL PORTAL para todos (un archivo por proyecto en el disco de datos y su respaldo en GitHub, con quien y cuando), y nada se da por guardado hasta que el servidor confirma lo que releyo de su disco: lo marcado va a una cola (copiada en el navegador), si falla se dice "Sin guardar" y se reintenta, se reenvia al volver y se manda al cerrar la pestana. Respaldo de los cuadros a Excel (Descripciones, Detalle con TODAS las incidencias, Totales) y CSV, y "Restaurar la clasificacion" desde ese archivo. El enlace compartido la ve sin cambiarla. Ademas: al actualizarse el portal (cada 5 min) el tablero ya no pasa por "Cargando el detalle..." ni las listas vuelven al inicio. CAMBIA EL SERVIDOR. Mas la cadena v1.366 ... v1.7)
// --- lo que sigue viene de la v1.366:
// (EL INDICE LIVIANO, el "federado liviano" (paso 2) para La Caleta: la prueba de capacidad mostro que el visor de Autodesk carga los 26 modelos en un minuto y que lo que tumbaba la pestana era el indice de propiedades que el visor arma encima. Con un federado grande (6 modelos, 1,5 GB u 8 M de entradas, o por el ajuste en Memoria) el indice es liviano: solo las propiedades utiles (categoria, familia, tipo, nivel, material, nombres, marcas, sectores, CGM/ANIN), pedidas a Autodesk con propFilter; las demas quedan pendientes, siguen en el desplegable y se leen de la base de Autodesk al elegirlas en un filtro. Anadir/quitar modelos e "Indexar TODO" lo respetan. Solo cliente. Mas la cadena v1.365 ... v1.7)
// --- lo que sigue viene de la v1.365:
// (UN MODELO DAÑADO EN AUTODESK NO BLOQUEA A LOS DEMAS. La prueba de capacidad de La Caleta lo retrato: «...ARQ-E3-010000.rvt», un anfitrion solo de vinculos, carga con 0 piezas y Autodesk no encuentra sus tablas de geometria/materiales (Failed to fetch .../geometry_ptrs.hl); despues de el, a todos los modelos siguientes les deja de llegar la geometria. Sin el, los 26 modelos cargaron en 1 min. Ahora el visor lo detecta al federar (0 piezas + esos errores), lo quita en el acto por "Quitar modelo", avisa (y si los siguientes quedaron sin geometria, pide volver a federar sin el), lo anota en el navegador y pregunta al volver a elegirlo; la prueba de capacidad lo marca «DAÑADO», corta la ronda y ofrece quitarlo de la lista (no se vuelve a agregar con la carpeta). Solo cliente. Mas la cadena v1.364 ... v1.7)
// --- lo que sigue viene de la v1.364:
// (PRUEBA DE CAPACIDAD: UN MODELO ATASCADO YA NO LA FRENA. Con la v1.399 Erick cargo 7 modelos de La Caleta sin caerse (2,12 GB de archivos, 190 MB de geometria) y el 8.o (CIV) dejo de recibir su geometria: la prueba lo espero 15 min. Ahora un modelo que en 2 min no avanza nada (ni el % de Autodesk, ni sus piezas, ni su geometria) se anota "se atasco", se quita (como "Quitar modelo" del visor) y se sigue; con 2 seguidos la ronda para sola; el que carga con 0 piezas (su vista no trae nada) se anota y se quita; «Detener» para en el acto; cada fila dice su formato, como se coloco y a cuanto quedo del primero; la ronda guarda los avisos de la consola de Autodesk; «Probarlo solo» dice si el problema es ese modelo o lo cargado antes; la franja de la C ya no dice ∞ (caja vacia invertida). Solo cliente. Mas la cadena v1.363 ... v1.7)
// --- lo que sigue viene de la v1.363:
// (PRUEBA DE CAPACIDAD, ARREGLO: cada modelo daba "Autodesk no pudo abrir el documento (Error: 400 ())". La prueba lo abria con el urn de la lista de la carpeta (mapaContenidos), codificado DOS veces (Autodesk ya da derivatives.data.id en base64); ahora lo pide como el visor al elegir un archivo (la ruta de su ultima version, /api/projects/:proyecto/items/:id/urn), 4 a la vez, diciendo cuales no se pudieron preparar; la lista guardada por la v1.398 se repara sola. El Autodesk de mentira de las pruebas es ahora como el de verdad (derivatives.data.id en base64, la tip de cada archivo) y el visor de prueba rechaza un urn que no es el de una version. Solo cliente. Mas la cadena v1.362 ... v1.7)
// --- lo que sigue viene de la v1.362:
// (PRUEBA DE CAPACIDAD: antes de construir el "federado liviano" para los ~90 modelos de La Caleta, se MIDE en el PC del administrador hasta cuantos modelos aguanta una pestana. Pagina aparte (capacidad.html), abierta desde "Memoria" (solo administrador) en otra pestana: carga los modelos de uno en uno y anota piezas, geometria, archivos y tiempo; ronda A como hoy (con la base de propiedades), B solo geometria (skipPropertyDb), C un piso (la carga selectiva de Autodesk, filter.spatial_query, con la franja en coordenadas del archivo); si la pestana se cae, al volver dice hasta donde llego. No toca el visor ni su sesion ni su aviso de caida; lo que toma del visor (pickViewable, la matriz modelo->visor, rdsPlanos) se lo da el servidor tal cual (/js/capacidad-comun.js). CAMBIA EL SERVIDOR. Mas la cadena v1.361 ... v1.7)
// --- lo que sigue viene de la v1.361:
// (MUCHOS MODELOS PESADOS: superponer un plano sobre una federacion pesada cerraba la pagina ("Out of Memory"). La lamina del plano superpuesto baja de hasta ~380 MB (lienzo, y otro tanto en la tarjeta grafica) a 4.096 px y 64 MB como mucho, y lo que se reemplaza se SUELTA (lamina de otra pagina u otro plano, parche de nitidez); los trazos van atados a la pagina de ESE PDF (antes otro PDF en la misma pagina heredaba las lineas del anterior). La cache de triangulos de las interferencias con tope (256 MB) y el presupuesto del indice cuenta el indice entero al anadir modelos. CANARIO en el PC: si la pagina muere a mitad de una carga, al volver no se reabre sola y pregunta. Boton "Memoria" (barra de arriba): lo que ocupa cada modelo, el indice, el plano y la cache, y "Cargar solo algunos niveles" (opcion ids del visor de Autodesk, comprobada contando piezas; el mapa de niveles de cada modelo se guarda en el equipo para pasar de un piso a otro). CAMBIA EL SERVIDOR (server.js: el peso de cada archivo). Mas la cadena v1.360 ... v1.7)
// --- lo que sigue viene de la v1.360:
// (ROOM DATA SHEET de La Caleta: sin areas validadas todavia (DIRESA sin oficio), la fila "Validada" de cada ficha pasa a "Área propuesta" con el area de la propuesta de PMA enviada a DIRESA (el PMA ANTEPROYECTO), con su unidad si la NTS 119 la mide junto a sus anexos; Sechura y Mancora siguen con "Validada". Solo cliente. Mas la cadena v1.359 ... v1.7)
// --- lo que sigue viene de la v1.359:
// ("¿Por que me aparece ese mensaje?": el ALMACEN del navegador lleno al federar. El servidor guarda hasta 40 MB de ajustes por usuario y el navegador unos 5: al entrar se copiaba todo y, si no cabia, la copia se cortaba a mitad, el visor esperaba 5 s, la compactacion no corria y el almacen quedaba lleno hasta la ultima letra. Ahora lo del servidor se copia hasta un presupuesto (lo que no cabe se lee de la MEMORIA de la sesion y sigue en el servidor), al guardar se hace sitio con lo que el servidor ya tiene igual y a salvo (con una LAPIDA para las otras pestanas), lo sincronizado que aun asi no cabe va al servidor enseguida, y el aviso dice QUE ocupa y abre "Vistas guardadas" con "Liberar espacio". CAMBIA EL SERVIDOR (server.js: GET /api/ajustes dice si su almacen es duradero). Mas la cadena v1.358 ... v1.7)
// --- lo que sigue viene de la v1.358:
// (Las VISTAS guardan los conjuntos -con su regla o sus elementos por nombre de modelo-, las interferencias -A, B, tolerancia y su lista, en compacto-, los modulos, las lineas de tiempo y los cortes, y otro usuario las abre por su enlace; el ALMACEN del navegador se compacta al entrar (fuera las corridas del calculo integral), AVISA si se llena y el panel de vistas dice cuanto ocupa; el "⚡" lleva sus elementos de verdad. HOSPITAL LA CALETA (III-1) en el Auditor PMA: la NTS 119 (836 ambientes) y la propuesta enviada a DIRESA (aun sin aceptar), atadas al modelo por el SHYD1_CODIGO AMBIENTE, con sus unidades (el ambiente con su medio bano, su esclusa...), generadas por herramientas/pma-caleta/genera.py. CAMBIA EL SERVIDOR (server.js: el resumen de cada vista). Mas la cadena v1.357 ... v1.7)
// --- lo que sigue viene de la v1.357:
// ("Dar acceso a alguien" (y en lote) con la eleccion "Como: Miembro" o "Como: Invitado (visitante)": el invitado es la licencia de visitante de siempre -la de "Solo visitante"-, entra solo por la tarjeta "Visitante"; en el lote, un quinto campo opcional por linea. CAMBIA EL SERVIDOR. Mas la cadena v1.356 ... v1.7)
// --- lo que sigue viene de la v1.356:
// ("Documentos del elemento" (barra izquierda): al seleccionar un elemento del modelo, los documentos de Forma que hablan de el -fichas, memorias, especificaciones, listados-, acotados por su especialidad (la de su categoria o la del codigo de su archivo), leidos una vez con los lectores de la Ficha y guardados en el servidor para todos; resaltado y con su pagina, "Abrir" en esa pagina y "¿Corresponde?" con la IA del visor. CAMBIA EL SERVIDOR. Mas la cadena v1.355 ... v1.7)
// --- lo que sigue viene de la v1.355:
// ("Uso de licencias": quien es cada "Sin identificar": solo, cuando vuelve a entrar o se le registra una licencia; por los MIEMBROS (Autodesk Forma) de los proyectos que abrio -la lista del panel de incidencias, comparando la huella del correo-; por "Probar correos"; o con un nombre puesto a mano, marcado como tal. CAMBIA EL SERVIDOR. Mas la cadena v1.354 ... v1.7)
// --- lo que sigue viene de la v1.354:
// ("Uso de licencias" recupera el USO ANTERIOR a la v1.389: los dias con certeza (y un minimo de horas) desde las huellas que si quedaron guardadas: cada ingreso con licencia (la historia de data-acceso.json en el respaldo de GitHub, version por version) y cada guardado de los ajustes de cada persona; los marca "recuperado" y en otro tono en el grafico. CAMBIA EL SERVIDOR. Mas la cadena v1.353 ... v1.7)
// --- lo que sigue viene de la v1.353:
// (La carga de un modelo de millones de nodos ya no deja la pagina "sin responder": el cierre del indice corre por pasos y el recorrido del arbol por tandas (lo mismo, en turnos); "Uso de licencias" en la portada (administrador): quien entra, que dias y cuantas horas, con el latido del visor, el grafico por dia, las licencias sin uso y el .csv. CAMBIA EL SERVIDOR. Mas la cadena v1.352 ... v1.7)
// --- lo que sigue viene de la v1.352:
// (Modo inmersivo en modelos PESADOS: los choques del personaje solo con lo CERCANO (una cuadricula del modelo, como en los juegos de mundo abierto; el choque lo sigue calculando el visor de Autodesk con su rayIntersect restringido a esos elementos, comprobado contra el metodo de siempre antes de usarlo); el DIAGNOSTICO DE FLUIDEZ ya no se cancela por un cuadro lento (solo si la pestana deja de verse) y mide los choques al caminar; el raton ya no queda atrapado si se sale justo cuando el navegador lo concede. Solo cliente. Mas la cadena v1.351 ... v1.7)
// --- lo que sigue viene de la v1.351:
// (El aviso de la tarjeta grafica ABRE la configuracion de graficos de Windows (ms-settings:display-advancedgraphics) con la ruta del navegador para "Examinar" y "Copiar la ruta"; el .reg queda como "otra forma", avisando que Windows 11 ("Control inteligente de aplicaciones") lo bloquea. Solo cliente. Mas la cadena v1.350 ... v1.7)
// --- lo que sigue viene de la v1.350:
// (La TARJETA GRAFICA del visor: pide la de alto rendimiento (powerPreference), lee con cual dibuja y, si es la integrada, avisa con los pasos y "Configurar con un clic" (un .reg de Windows: Alto rendimiento para Chrome, Edge, Brave y Firefox), confirma "Listo" al volver con la potente; el administrador ve en "Tarjetas graficas" (portada) la tarjeta de cada persona y su ultima prueba de fluidez; y en el modo inmersivo, Pausa > "Diagnostico de fluidez" con una prueba automatica (una vuelta con cada calidad) y su veredicto. CAMBIA EL SERVIDOR. Mas la cadena v1.349 ... v1.7)
// --- lo que sigue viene de la v1.349:
// (Modo inmersivo: el panel de AMBIENTES (B) como Modelos / Planos, con "Transportar al ambiente"; al entrar a cada ambiente el asistente dice si CUMPLE la norma DIRESA (el Auditor PMA: el oficio del proyecto o la NTS 113) y que le falta; "Emplazar mapa con modelo manualmente" (2 puntos, como "Enlazar con 2 puntos"), guardado para el equipo; y el EQUIPAMIENTO y MOBILIARIO del plano vs el del modelo (en su sitio, desplazado, falta, sobra), marcado en el mapa. CAMBIA EL SERVIDOR. Mas la cadena v1.348 ... v1.7)
// --- lo que sigue viene de la v1.348:
// (Modo inmersivo: "Bueno" mas fluido (en movimiento se aligera sin dejar de dibujar todo el modelo; hasta Full HD); la PALETA con 8 opciones (+ Restablecer ultimo oculto, Restablecer todos y Regla con todos los tipos de medicion del visor); MODO AEREO (F) sin atravesar muros ni losas; MODELOS / PLANOS en el recorrido: el asistente pregunta por voz y mensaje, analiza los planos del nivel, recomienda los generales y el plano elegido queda como MINIMAPA (M: en grande), sin abrir la ventana de planos. Solo cliente. Mas la cadena v1.347 ... v1.7)
// --- lo que sigue viene de la v1.347:
// (Modo inmersivo: GRAFICOS Bueno / Regular / Bajo con el Automatico que elige segun el equipo; PALETA al hacer clic sobre un elemento (Ver propiedades con TODOS los parametros, Lanzar incidencia, Ocultar elemento, Transparencia de elemento, Tomar notas); el ASISTENTE acompana el recorrido. Anotar: "Guardar anotacion" (imagen) y "Anotaciones guardadas" con descarga. CAMBIA EL SERVIDOR. Mas la cadena v1.346 ... v1.7)
// --- lo que sigue viene de la v1.346:
// (Modo inmersivo: ya no desaparecen muros ni mobiliario al caminar (dibujo completo, camara solo si cambia); Modelos / Planos: el nivel no colorea el modelo y la especialidad es el penultimo codigo (MD = Equipamiento). Solo cliente. Mas la cadena v1.345 ... v1.7)
// --- lo que sigue viene de la v1.345:
// (Portal de proyectos: sin la pestana "Resumen", "Linea de tiempo Documentos / Flujos" y, en el enlace compartido, "Estimacion de avance" deshabilitada (el servidor ya no le manda el plan, las fechas clave ni la meta). CAMBIA EL SERVIDOR. Mas la cadena v1.344 ... v1.7)
// --- lo que sigue viene de la v1.344:
// (Modelos / Planos reconoce TODOS los planos: el indice de documentos lo recorre el servidor entero (sin el tope de 600 carpetas), un plano por codigo (la copia vigente), sectores con varias letras, nombre de especialidad por sus planos; y el MODO INMERSIVO (recorrer el proyecto como un videojuego). CAMBIA EL SERVIDOR. Mas la cadena v1.343 ... v1.7)
// --- lo que sigue viene de la v1.343:
// (Los ejes (lineas) se ven al filtrarlos; componente "Modelos / Planos": los planos del nivel elegido, por especialidad. Solo cliente. Mas la cadena v1.342 ... v1.7)
// --- lo que sigue viene de la v1.342:
// (Modelos: el servidor SOLO GUARDA el indice que sube el visor; el portal lo arma en el navegador y calcula con las funciones del visor; copia en el navegador y devolucion tras un despliegue. CAMBIA EL SERVIDOR. Mas la cadena v1.341 ... v1.7)
// --- lo que sigue viene de la v1.341:
// (Modelos: "Extraer" abre el modelo DIRECTO en el visor (entrar=1) y vuelve solo; cifras con las reglas del visor; los indices en un hilo aparte. CAMBIA EL SERVIDOR. Mas la cadena v1.340 ... v1.7)
// --- lo que sigue viene de la v1.340:
// (El portal de modelos usa el VISOR: "Extraer" abre el modelo en el visor, que lo indexa como siempre y sube su indice al portal. CAMBIA EL SERVIDOR. Mas la cadena v1.339 ... v1.7)
// --- lo que sigue viene de la v1.339:
// (Modelos: diagnostico del modelo (propiedades crudas de una muestra) para ajustar la clasificacion con datos reales. CAMBIA EL SERVIDOR. Mas la cadena v1.338 ... v1.7)
// --- lo que sigue viene de la v1.338:
// (Modelos: nada en /tmp y sin indice auxiliar sobre la base del modelo (Render: /tmp de 2 GB, 512 MB). CAMBIA EL SERVIDOR. Mas la cadena v1.337 ... v1.7)
// --- lo que sigue viene de la v1.337:
// (Modelos: cifras como el visor (categoria de __category__ con CANON de app.js, partes que heredan), valores al costado, panel minimizable. CAMBIA EL SERVIDOR. Mas la cadena v1.336 ... v1.7)
// --- lo que sigue viene de la v1.336:
// (Modelos: preparado para 3 millones de objetos (arreglos por id, estadisticas en SQLite, API con tandas en vuelo), avisos en el momento, trabajo que ya no existe. CAMBIA EL SERVIDOR. Mas la cadena v1.335 ... v1.7)
// --- lo que sigue viene de la v1.335:
// (Modelos como el visor: base de propiedades primero, indice SQLite por modelo, llenado e inventario del visor, graficos que filtran, Carpetas con descripcion. CAMBIA EL SERVIDOR; Node 22.13+. Mas la cadena v1.334 ... v1.7)
// --- lo que sigue viene de la v1.334:
// (Modelos: conteo de archivos guardado; extraccion que espera a Autodesk y lee la base de propiedades. CAMBIA EL SERVIDOR. Mas la cadena v1.333 ... v1.7)
// --- lo que sigue viene de la v1.333:
// (La lista de carpetas ya no se queda pegada arriba al marcar una casilla. Solo cliente. Mas la cadena v1.332 ... v1.7)
// --- lo que sigue viene de la v1.332:
// (Descripciones sin volver al inicio; elegir desde el detalle; todos los usuarios. Solo cliente. Mas la cadena v1.331 ... v1.7)
// --- lo que sigue viene de la v1.331:
// (Clic en descripcion arreglado; enlaces limitados a proyectos. CAMBIA EL SERVIDOR. Mas la cadena v1.330 ... v1.7)
// --- lo que sigue viene de la v1.330:
// (Extraccion: TODOS los parametros de los elementos (Revit en espanol, claves con tilde). CAMBIA EL SERVIDOR. Mas la cadena v1.329 ... v1.7)
// --- lo que sigue viene de la v1.329:
// (Extraccion: el guardado ya no cae; prueba de punta a punta de la ruta real. CAMBIA EL SERVIDOR. Mas la cadena v1.328 ... v1.7)
// --- lo que sigue viene de la v1.328:
// (Extraccion con la consulta "$in"; analisis al dia tras cada corrida; enlaces reutilizables. CAMBIA EL SERVIDOR. Mas la cadena v1.327 ... v1.7)
// --- lo que sigue viene de la v1.327:
// (Portales solo con inicio de sesion de Autodesk; zona de incidencias reordenada. CAMBIA EL SERVIDOR. Mas la cadena v1.326 ... v1.7)
// --- lo que sigue viene de la v1.326:
// (Modelos: elegir y extraer; el censo conserva la version de Forma de los modelos. CAMBIA EL SERVIDOR. Mas la cadena v1.325 ... v1.7)
// --- lo que sigue viene de la v1.325:
// (Varias carpetas por nivel; pre portada propia; sin reinicio; modelos con el conteo del visor. CAMBIA EL SERVIDOR. Mas la cadena v1.324 ... v1.7)
// --- lo que sigue viene de la v1.324:
// (Modelos DEO - Estudios directo sobre Autodesk Forma con la cuenta de quien entra. CAMBIA EL SERVIDOR. Mas la cadena v1.323 ... v1.7)
// --- lo que sigue viene de la v1.323:
// (Modelos DEO - Estudios: parametros de los modelos BIM sin abrirlos. CAMBIA EL SERVIDOR. Mas la cadena v1.322 ... v1.7)
// --- lo que sigue viene de la v1.322:
// (Proyectos DEO - Estudios; completitud del analisis; carpetas en Flujos e incidencias del visor. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.321 ... v1.7)
// --- lo que sigue viene de la v1.321:
// (Portal: todos los proyectos por tipologia, pre portada, tablas de incidencias, cajetin 4 parejo. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.320 ... v1.7)
// --- lo que sigue viene de la v1.320:
// (Portal: una seleccion para todo, 5 cajetines, KPI junto a las pestanas, clic que filtra todo. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.319 ... v1.7)
// --- lo que sigue viene de la v1.319:
// (Portal: Ir al visor nuevo; seleccion de carpetas tambien en Flujos e incidencias; KPI por seleccion; buscadores. CAMBIA EL SERVIDOR (reporte-forma.js).
//  Mas la cadena v1.318 ... v1.7)
// --- lo que sigue viene de la v1.318:
// (Portal compartido por enlace con vencimiento; simulacion del plan y las fechas clave. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.317 ... v1.7)
// --- lo que sigue viene de la v1.317:
// (Portal: analisis de documentos guardado; solo el administrador lo actualiza; sin Metodo de calculo. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.316 ... v1.7)
// --- lo que sigue viene de la v1.316:
// (Portal: un solo tablero sin iframe, graficos de la instantanea dentro del reporte, ver en grande, panel izquierdo minimizable. Solo cliente.
//  Mas la cadena v1.315 ... v1.7)
// --- lo que sigue viene de la v1.315:
// (Portal: el reporte en vivo dentro del tablero principal, con su ancho y sus colores. Solo cliente.
//  Mas la cadena v1.314 ... v1.7)
// --- lo que sigue viene de la v1.314:
// (Portal con app.js minificado: fuente/app.js; Avance de modelado; paquete de Design Automation. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.313 ... v1.7)
// --- lo que sigue viene de la v1.313:
// (Edicion de parametros desde el visor + complemento de Revit que los aplica. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.312 ... v1.7)
// --- lo que sigue viene de la v1.312:
// (Portal con cuenta de Autodesk; Documentacion en Forma en vivo con el reporte del visor; plan de la Curva S en el servidor.
//  CAMBIA EL SERVIDOR. Mas la cadena v1.311 ... v1.7)
// --- lo que sigue viene de la v1.311:
// (El visitante sin Informes automaticos, sin Documentos de proyecto y sin asistente, en ningun momento. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.310 ... v1.7)
// --- lo que sigue viene de la v1.310:
// (Categoria/Familia/Tipo anclados en lo declarado (La Caleta), el doble indexado, diagnosticos con su nombre,
//  estado de la copia elegido por el usuario, cuenta de los informes que se reactiva sola, sin tokens en los errores.
//  CAMBIA EL SERVIDOR. Mas la cadena v1.309 ... v1.7)

const fs = require('fs');
const cp = require('child_process');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };

console.log('--- 1. Lo nuevo de la version ---');
{ const s418 = fs.readFileSync('server.js', 'utf8'), p418 = fs.readFileSync('public/js/portal.js', 'utf8'), h418 = fs.readFileSync('public/portal.html', 'utf8');
  ok(s418.includes("const PORT_PID = '__portafolio';") && s418.includes('function fgPortafolioArchivos(permitido) {') && p418.includes('function poTableroPortafolio(host) {') && p418.includes("const PO_MULTI = new Set(['i:categoría', 'i:estado', 'f:estado',") &&
     h418.includes('#pListaCaja { display:none; }') && fs.existsSync('pruebas-v418.js'),
     'v1.418: la pantalla inicial con los graficos del tablero de todos los proyectos, tarjetas por tipologia, "Ver graficos de proyecto", seleccion multiple; bateria pruebas-v418.js'); }
{ const s417 = fs.readFileSync('server.js', 'utf8'), p417 = fs.readFileSync('public/js/portal.js', 'utf8');
  ok(s417.includes('function tokenVivoSesion(sid, tokenInicial) {') && s417.includes("const tk = typeof token === 'function' ? await token() : token;   // v1.417: el permiso vivo (una funcion) se resuelve en cada peticion") &&
     s417.includes("await fgAnaliza(pid, hub, tokenVivoSesion(req.session.sid, req.session.token), quienLee, job, false);") && s417.includes('function paAnotaSesion(c, req) {') &&
     p417.includes("const g = $p('pGenerar'); if (g) g.style.display = 'none';") && !p417.includes("if (!PO_ENLACE) setTimeout(() => poPrePortada(true), 300);") && fs.existsSync('pruebas-v417.js'),
     'v1.417: el permiso vivo en las lecturas largas, la actualizacion programada con la cuenta de quien la guarda, la barra sin "Tomar instantanea ahora" ni "Pre portada"; bateria pruebas-v417.js'); }
const srv416 = fs.readFileSync('server.js', 'utf8'), po416 = fs.readFileSync('public/js/portal.js', 'utf8');
ok(srv416.includes("app.put('/api/portal/actualizacion', requirePortal,") && srv416.includes("fgActualizaGuardados('programada ' + h, conf.proyectos)") && srv416.includes("const puedeGenerar = !!(req.session && req.session.pase && req.session.admin);") &&
   po416.includes('function poAutoAbre() {') && po416.includes("for (const id of ['pActualizar', 'pAuto'])") && fs.existsSync('pruebas-v416.js'),
   'v1.416: la actualizacion automatica del portal (dos horas, proyectos elegidos; solo administrador) y la barra solo para el administrador; bateria pruebas-v416.js');
ok(fs.readFileSync('public/js/interfaz-nueva.js', 'utf8').includes("function inAbrePropio(m, nombre) {") && fs.readFileSync('public/js/interfaz-nueva.js', 'utf8').includes("inAbrePropio(m, nombre); }, true);") &&
   fs.readFileSync('pruebas-v406.js', 'utf8').includes('v1.415: si el archivo del componente no cargo'),
   'v1.415: un clic en un componente con ventana propia nunca se queda en silencio (lo dice si su archivo no cargo o si falla); probado en pruebas-v406.js');
const srv = fs.readFileSync('server.js', 'utf8'), sup = fs.existsSync('supervision-servidor.js') ? fs.readFileSync('supervision-servidor.js', 'utf8') : '', html = fs.readFileSync('public/index.html', 'utf8'), inn = fs.readFileSync('public/js/interfaz-nueva.js', 'utf8');
const vl = fs.existsSync('public/js/verifica-levantamiento.js') ? fs.readFileSync('public/js/verifica-levantamiento.js', 'utf8') : '';
const fl = fs.existsSync('public/js/flujos-hospitalarios.js') ? fs.readFileSync('public/js/flujos-hospitalarios.js', 'utf8') : '';
const sa = fs.existsSync('public/js/sala-coordinacion.js') ? fs.readFileSync('public/js/sala-coordinacion.js', 'utf8') : '';
const iMonta = srv.indexOf("require('./supervision-servidor').monta(app, {"), i404 = srv.indexOf("app.use('/api', (req, res) => res.status(404).json({ error: 'no-existe', ruta: req.path }));");
ok(iMonta > 0 && i404 > iMonta && sup.includes("app.get('/api/levantamiento/:proj/incidencias', requireAuth, noVisitante(MSG_LEV)") && sup.includes("app.get('/api/sala/:c/eventos', requireAuth, (req, res) => {") &&
   sup.includes("'Cache-Control': 'no-cache, no-transform'") && sup.includes("app.put('/api/flujos/:proj/config', requireAuth, (req, res) => {") && fs.existsSync('pruebas-v415.js'),
   'v1.413: el servidor monta supervision-servidor.js ANTES del 404 de /api (incidencias con su version, la sala con eventos sin compresion, la configuracion de flujos); bateria pruebas-v415.js');
ok(vl.includes('await X.compara();') && vl.includes("W.vlAlterna = alterna;") && fl.includes("W.flAlterna = alterna;") && sa.includes("W.saAlterna = alterna;") &&
   /<script src="js\/verifica-levantamiento\.js\?v=548"><\/script>/.test(html) && /<script src="js\/flujos-hospitalarios\.js\?v=548"><\/script>/.test(html) && /<script src="js\/sala-coordinacion\.js\?v=548"><\/script>/.test(html),
   'v1.413: los tres componentes en el visor (Verificar levantamiento con "Comparar versiones", Flujos hospitalarios y la Sala en vivo)');
ok(inn.includes("['Analisis desde modelos', 'Verificar levantamiento', 'in-levanta', 'izq'],") && inn.includes("['Analisis desde modelos', 'Flujos hospitalarios', 'in-flujos', 'izq'],") && /js\/interfaz-nueva\.js\?v=548/.test(html),
   'v1.413: interfaz nueva con los dos componentes nuevos (token 481)');

console.log('--- 2. Bateria de la version ---');
try { cp.execSync('node pruebas-v418.js', { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  pruebas-v418.js'); }
catch (e) { console.log('FALLO pruebas-v418.js\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '')); fallos++; }
try { cp.execSync('node pruebas-v417.js', { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  pruebas-v417.js'); }
catch (e) { console.log('FALLO pruebas-v417.js\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '')); fallos++; }
try { cp.execSync('node pruebas-v416.js', { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  pruebas-v416.js'); }
catch (e) { console.log('FALLO pruebas-v416.js\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '')); fallos++; }
try { cp.execSync('node pruebas-v415.js', { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  pruebas-v415.js'); }
catch (e) { console.log('FALLO pruebas-v415.js\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => /^FALLO|== /.test(l)).join('\n') : '')); fallos++; }
if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
console.log('\n== v1.382 EN ORDEN ==');
// La cadena anterior (v1.381 -> ... -> v1.7): todas las baterias de siempre.
try {
  cp.execSync('node verifica-v1.381.js', { stdio: 'pipe', timeout: 23400000 });
  console.log('== cadena v1.381 -> ... -> v1.7 SIGUE EN ORDEN ==');
} catch (e) {
  console.log('== ATENCION: fallo la cadena anterior ==');
  console.log(e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '');
  process.exit(1);
}
