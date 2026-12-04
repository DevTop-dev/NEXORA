"""UI strings: key|Română|Magyar|English. Educational terms follow Romanian/Hungarian school usage."""
_RAW = """
tagline|Educație, fără limite.|Oktatás, korlátok nélkül.|Education, Without Limits.
hero_text|Catalog electronic, orar, teme și comunicare — într-o singură platformă sigură pentru elevi, profesori, părinți și administratori.|E-napló, órarend, házi feladatok és kommunikáció — egyetlen biztonságos platformon diákoknak, tanároknak, szülőknek és adminisztrátoroknak.|Gradebook, timetable, homework and communication — one secure platform for students, teachers, parents and administrators.
skip|Sari la conținut|Ugrás a tartalomra|Skip to content
dashboard|Panou|Irányítópult|Dashboard
timetable|Orar|Órarend|Timetable
grades|Note|Jegyek|Grades
homework|Teme|Házi feladat|Homework
attendance|Absențe|Hiányzások|Attendance
exams|Teste|Dolgozatok|Tests
materials|Materiale|Tananyagok|Materials
messages|Mesaje|Üzenetek|Messages
calendar|Calendar|Naptár|Calendar
statistics|Statistici|Statisztika|Statistics
achievements|Realizări|Eredmények|Achievements
summary|Rezumat|Összegzés|Summary
announcements|Anunțuri|Közlemények|Announcements
documents|Documente|Dokumentumok|Documents
my_classes|Clasele mele|Osztályaim|My classes
users|Utilizatori|Felhasználók|Users
classes|Clase|Osztályok|Classes
subjects|Materii|Tantárgyak|Subjects
years|Ani școlari|Tanévek|Academic years
analytics|Analize|Elemzések|Analytics
audit_log|Jurnal de audit|Auditnapló|Audit log
settings_school|Setări școală|Iskolai beállítások|School settings
settings|Setări|Beállítások|Settings
notifications|Notificări|Értesítések|Notifications
more|Mai mult|Továbbiak|More
theme|Temă|Téma|Theme
theme_system|Sistem|Rendszer|System
theme_light|Luminos|Világos|Light
theme_dark|Întunecat|Sötét|Dark
account|Cont|Fiók|Account
logout|Deconectare|Kijelentkezés|Sign out
login|Autentificare|Bejelentkezés|Sign in
login_hint|Introdu datele contului tău.|Add meg a fiókod adatait.|Enter your account details.
email|E-mail|E-mail|Email
password|Parolă|Jelszó|Password
current_password|Parola curentă|Jelenlegi jelszó|Current password
new_password|Parolă nouă|Új jelszó|New password
repeat_password|Repetă parola|Jelszó megerősítése|Repeat password
forgot_password|Ai uitat parola?|Elfelejtetted a jelszavad?|Forgot your password?
reset_password|Resetare parolă|Jelszó visszaállítása|Reset password
reset_hint|Îți trimitem un link de resetare.|Küldünk egy visszaállító linket.|We will send you a reset link.
reset_sent|Dacă adresa există, am trimis instrucțiunile de resetare.|Ha a cím létezik, elküldtük a visszaállítási utasításokat.|If the address exists, reset instructions have been sent.
send_link|Trimite linkul|Link küldése|Send link
back_login|Înapoi la autentificare|Vissza a bejelentkezéshez|Back to sign in
back_home|Înapoi acasă|Vissza a főoldalra|Back home
pw_rules|Minim 10 caractere, litere mari și mici și cel puțin o cifră.|Legalább 10 karakter, kis- és nagybetű és legalább egy számjegy.|At least 10 characters with upper and lower case letters and a digit.
pw_short|Parola este prea scurtă.|A jelszó túl rövid.|Password is too short.
pw_weak|Parola trebuie să conțină litere mari, mici și cifre.|A jelszónak kis- és nagybetűt és számjegyet kell tartalmaznia.|Password needs upper and lower case letters and a digit.
pw_mismatch|Parolele nu coincid.|A jelszavak nem egyeznek.|Passwords do not match.
bad_login|E-mail sau parolă incorectă.|Hibás e-mail vagy jelszó.|Incorrect email or password.
locked|Cont blocat temporar după prea multe încercări. Încearcă peste 15 minute.|A fiók átmenetileg zárolva van. Próbáld újra 15 perc múlva.|Account temporarily locked after too many attempts. Try again in 15 minutes.
too_many|Prea multe încercări. Așteaptă puțin.|Túl sok próbálkozás. Várj egy kicsit.|Too many attempts. Please wait.
bad_code|Cod incorect.|Hibás kód.|Incorrect code.
verify|Verifică|Ellenőrzés|Verify
cancel|Anulează|Mégse|Cancel
save|Salvează|Mentés|Save
saved|Salvat|Mentve|Saved
create|Creează|Létrehozás|Create
delete|Șterge|Törlés|Delete
send|Trimite|Küldés|Send
publish|Publică|Közzététel|Publish
submit|Trimite lucrarea|Beadás|Submit
resubmit|Retrimite|Újra beadás|Resubmit
search|Caută|Keresés|Search
all|Toate|Összes|All
see_all|Vezi tot|Összes|See all
print|Tipărește|Nyomtatás|Print
generated|Generat la|Készült|Generated
demo_env|Mediu demonstrativ|Demó környezet|Demonstration environment
demo_hint|Conturile și datele de mai jos sunt fictive, doar pentru demonstrație.|Az alábbi fiókok és adatok kitalált demó adatok.|The accounts and data below are fictional demo data.
offline_banner|Ești offline — se afișează ultimele date încărcate.|Offline vagy — az utoljára betöltött adatok láthatók.|You are offline — showing previously loaded data.
err_400|Cerere invalidă sau expirată.|Érvénytelen vagy lejárt kérés.|Invalid or expired request.
err_403|Nu ai permisiunea de a accesa această pagină.|Nincs jogosultságod az oldal megtekintéséhez.|You do not have permission to access this page.
err_404|Pagina nu a fost găsită.|Az oldal nem található.|Page not found.
err_500|A apărut o eroare. Încearcă din nou.|Hiba történt. Próbáld újra.|Something went wrong. Please try again.
file_type|Tip de fișier nepermis.|Nem engedélyezett fájltípus.|File type not allowed.
file_big|Fișierul depășește 10 MB.|A fájl meghaladja a 10 MB-ot.|File exceeds 10 MB.
empty_submission|Adaugă text sau un fișier.|Adj meg szöveget vagy fájlt.|Add text or a file.
email_taken|Adresa de e-mail este deja folosită.|Ez az e-mail cím már foglalt.|That email address is already in use.
no_data|Nu există date încă.|Még nincs adat.|No data yet.
role_student|Elev|Diák|Student
role_teacher|Profesor|Tanár|Teacher
role_parent|Părinte|Szülő|Parent
role_admin|Administrator|Adminisztrátor|Administrator
role|Rol|Szerep|Role
hello|Salut, {name}|Szia, {name}|Hello, {name}
today|Astăzi|Ma|Today
day|Zi|Nap|Day
week|Săptămână|Hét|Week
month|Lună|Hónap|Month
overall_avg|Media generală|Összátlag|Overall average
pass_mark_is|Nota de trecere: {n}|Elégséges: {n}|Pass mark: {n}
unexcused|Nemotivate|Igazolatlan|Unexcused
excused|Motivate|Igazolt|Excused
late|Întârzieri|Késés|Late
present|Prezent|Jelen|Present
absences|Absențe|Hiányzások|Absences
absences_total|Total absențe|Összes hiányzás|Total absences
pending_homework|Teme de făcut|Teendő házi feladatok|Pending homework
submitted_homework|Trimise|Beadva|Submitted
next_due|Următorul termen|Következő határidő|Next due
all_done|Totul făcut|Minden kész|All done
upcoming_tests|Teste apropiate|Közelgő dolgozatok|Upcoming tests
next_lesson|Următoarea oră|Következő óra|Next lesson
no_lessons|Nicio oră programată.|Nincs órarendi óra.|No lessons scheduled.
no_lessons_today|Nicio oră astăzi.|Ma nincs óra.|No lessons today.
performance|Performanță pe materii|Teljesítmény tantárgyanként|Performance by subject
grade_trend|Evoluția mediei|Átlag alakulása|Grade trend
latest_grades|Ultimele note|Legutóbbi jegyek|Latest grades
latest_absences|Ultimele absențe|Legutóbbi hiányzások|Latest absences
no_grades|Nicio notă încă.|Még nincs jegy.|No grades yet.
no_homework|Nicio temă.|Nincs házi feladat.|No homework.
no_tests|Niciun test programat.|Nincs ütemezett dolgozat.|No tests scheduled.
no_absences|Nicio absență.|Nincs hiányzás.|No absences.
no_absences_hint|Prezență excelentă!|Kiváló jelenlét!|Great attendance!
no_notifications|Nicio notificare.|Nincs értesítés.|No notifications.
no_notifications_hint|Vei fi anunțat aici despre note, absențe și teme.|Itt értesülsz a jegyekről, hiányzásokról és feladatokról.|You will be notified here about grades, absences and homework.
no_materials|Niciun material.|Nincs tananyag.|No materials.
no_documents|Niciun document.|Nincs dokumentum.|No documents.
no_announcements|Niciun anunț.|Nincs közlemény.|No announcements.
no_events|Niciun eveniment.|Nincs esemény.|No events.
no_observations|Nicio observație.|Nincs megjegyzés.|No observations.
no_children|Niciun copil asociat|Nincs hozzárendelt gyermek|No linked children
no_children_hint|Cere administratorului școlii să asocieze contul tău cu elevul.|Kérd az iskola adminisztrátorát, hogy kapcsolja össze a fiókodat a diákkal.|Ask the school administrator to link your account to your child.
no_students|Niciun elev.|Nincs diák.|No students.
no_classes|Nicio clasă.|Nincs osztály.|No classes.
no_contacts|Nu ai contacte disponibile pentru mesaje.|Nincs elérhető kapcsolat az üzenetküldéshez.|No contacts available for messaging.
no_messages|Niciun mesaj.|Nincs üzenet.|No messages.
no_messages_hint|Începe o conversație cu un profesor.|Indíts beszélgetést egy tanárral.|Start a conversation with a teacher.
no_at_risk|Niciun elev sub 5,5.|Nincs 5,5 alatti diák.|No students below 5.5.
no_active_year|Niciun an școlar activ|Nincs aktív tanév|No active academic year
overdue|Întârziat|Késik|Overdue
st_pending|De făcut|Teendő|To do
st_submitted|Trimis|Beadva|Submitted
st_graded|Notat|Értékelve|Graded
st_returned|Returnat|Visszaadva|Returned
due|Termen|Határidő|Due
deadline|Termen limită|Határidő|Deadline
assignment|Cerință|Feladat|Assignment
your_work|Lucrarea ta|A te munkád|Your work
answer|Răspuns|Válasz|Answer
attach_file|Atașează fișier|Fájl csatolása|Attach file
late_submission|Predat cu întârziere|Késve beadva|Submitted late
feedback|Feedback|Visszajelzés|Feedback
parent_readonly|Părinții pot doar vizualiza.|A szülők csak megtekinthetik.|Parents have read-only access.
past|Trecute|Korábbi|Past
history|Istoric|Előzmények|History
by_month|Pe luni|Havonta|By month
period|Ora|Óra|Period
all_subjects|Toate materiile|Minden tantárgy|All subjects
semester|Semestrul|Félév|Semester
annual_avg|Media anuală|Évi átlag|Annual average
avg|Media|Átlag|Average
with_thesis|cu teză|témazáróval|with thesis
grade|Nota|Jegy|Grade
grade_history|Istoricul notelor|Jegyek alakulása|Grade history
grade_distribution|Distribuția notelor|Jegyek eloszlása|Grade distribution
observations|Observații|Megjegyzések|Observations
obs_positive|Pozitivă|Pozitív|Positive
obs_negative|Negativă|Negatív|Negative
obs_neutral|Neutră|Semleges|Neutral
kind_oral|Oral|Szóbeli|Oral
kind_written|Scris|Írásbeli|Written
kind_test|Test|Dolgozat|Test
kind_thesis|Teză|Témazáró|Thesis
kind_homework|Temă|Házi feladat|Homework
kind_project|Proiect|Projekt|Project
class_percentile|Poziție în clasă|Helyezés az osztályban|Class standing
percentile_note|procent din colegi cu media mai mică sau egală|a nálam kisebb vagy egyenlő átlagú társak aránya|share of classmates with an equal or lower mean
semester_comparison|Comparație între semestre|Félévek összehasonlítása|Semester comparison
achievements_hint|Se calculează automat din rezultatele tale.|Automatikusan számolódik az eredményeidből.|Calculated automatically from your results.
ach_top|Nota maximă|Maximális jegy|Top grade
ach_top_d|Ai primit nota maximă.|Megkaptad a maximális jegyet.|You earned the top grade.
ach_streak|Serie de 9+|9+ sorozat|9+ streak
ach_streak_d|Trei note de 9 sau 10 la rând.|Három 9-es vagy 10-es jegy egymás után.|Three grades of 9 or 10 in a row.
ach_attend|Prezență perfectă|Hibátlan jelenlét|Perfect attendance
ach_attend_d|Nicio absență nemotivată în ultimele 30 de zile.|Nincs igazolatlan hiányzás az elmúlt 30 napban.|No unexcused absences in the last 30 days.
ach_homework|Teme la timp|Határidőre leadott házik|On-time homework
ach_homework_d|Predă 5 teme la termen.|Adj be 5 házit határidőre.|Hand in 5 assignments on time.
ach_improve|În progres|Fejlődés|Improving
ach_improve_d|Media semestrului II este peste semestrul I.|A második félév átlaga meghaladja az elsőt.|Semester II average is above semester I.
ach_honor|Media de onoare|Kitűnő átlag|Honor roll
ach_honor_d|Media generală de cel puțin 9.|Legalább 9-es összátlag.|Overall average of at least 9.
weekly_summary|Rezumat săptămânal|Heti összegzés|Weekly summary
last_7_days|ultimele 7 zile|elmúlt 7 nap|last 7 days
new_grades|Note noi|Új jegyek|New grades
homework_due_week|Teme cu termen în 7 zile|7 napon belüli házik|Homework due within 7 days
tests_next_week|Teste săptămâna viitoare|Jövő heti dolgozatok|Tests next week
chg_cancelled|Anulată|Elmarad|Cancelled
chg_substitute|Suplinire|Helyettesítés|Substitute
chg_room|Altă sală|Teremváltás|Room change
schedule_changes|Modificări de orar|Órarendi változások|Schedule changes
schedule_change|Modificare orar|Órarendi változás|Schedule change
substitute_teacher|Profesor suplinitor|Helyettesítő tanár|Substitute teacher
change|Modifică|Módosít|Change
change_notify_note|Elevii, părinții și profesorii afectați sunt notificați automat.|Az érintett diákok, szülők és tanárok automatikusan értesítést kapnak.|Affected students, parents and teachers are notified automatically.
school_calendar|Calendarul școlii|Iskolai naptár|School calendar
upcoming_events|Evenimente apropiate|Közelgő események|Upcoming events
ek_event|Eveniment|Esemény|Event
ek_holiday|Vacanță|Szünet|Holiday
ek_exam|Examen|Vizsga|Exam
ek_meeting|Ședință|Értekezlet|Meeting
new_announcement|Anunț nou|Új közlemény|New announcement
title|Titlu|Cím|Title
message|Mesaj|Üzenet|Message
class|Clasa|Osztály|Class
whole_school|Toată școala|Az egész iskola|Whole school
audience|Public|Közönség|Audience
aud_all|Toți|Mindenki|Everyone
aud_students|Elevi|Diákok|Students
aud_teachers|Profesori|Tanárok|Teachers
aud_parents|Părinți|Szülők|Parents
important|Important|Fontos|Important
mark_all_read|Marchează tot ca citit|Összes olvasottnak jelölése|Mark all as read
nk_grade|Note|Jegyek|Grades
nk_absence|Absențe|Hiányzások|Absences
nk_homework|Teme|Házi feladat|Homework
nk_exam|Teste|Dolgozatok|Tests
nk_schedule|Orar|Órarend|Schedule
nk_message|Mesaje|Üzenetek|Messages
nk_announcement|Anunțuri|Közlemények|Announcements
nk_event|Evenimente|Események|Events
in_app|În aplicație|Alkalmazásban|In-app
browser_notif_enable|Activează notificările în browser|Böngészőértesítések bekapcsolása|Enable browser notifications
browser_notif_on|Notificările în browser sunt active|A böngészőértesítések aktívak|Browser notifications enabled
push_note|Notificările browser apar cât timp aplicația este deschisă. Push în fundal necesită configurare server (vezi README).|A böngészőértesítések az alkalmazás megnyitása alatt jelennek meg. A háttér push szerverbeállítást igényel (lásd README).|Browser notifications show while the app is open. Background push needs server configuration (see README).
new_message|Mesaj nou|Új üzenet|New message
search_messages|Caută în conversații|Keresés a beszélgetésekben|Search conversations
recipients|Destinatari|Címzettek|Recipients
group|Grup|Csoport|Group
group_hint|Selectează mai mulți destinatari pentru o conversație de grup.|Több címzett kiválasztásával csoportos beszélgetés indul.|Select several recipients to start a group conversation.
write_message|Scrie un mesaj…|Írj üzenetet…|Write a message…
students|Elevi|Diákok|Students
teachers|Profesori|Tanárok|Teachers
parents|Părinți|Szülők|Parents
student|Elev|Diák|Student
user|Utilizator|Felhasználó|User
profile|Profil|Profil|Profile
language|Limba|Nyelv|Language
privacy|Confidențialitate|Adatvédelem|Privacy
privacy_text|Poți descărca o copie a datelor tale personale (GDPR).|Letöltheted a személyes adataid másolatát (GDPR).|You can download a copy of your personal data (GDPR).
export_my_data|Descarcă datele mele|Adataim letöltése|Download my data
sessions|Sesiuni active|Aktív munkamenetek|Active sessions
revoke|Revocă|Visszavonás|Revoke
twofa|Autentificare în doi pași|Kétlépcsős azonosítás|Two-factor authentication
twofa_hint|Introdu codul din aplicația de autentificare.|Add meg a hitelesítő alkalmazás kódját.|Enter the code from your authenticator app.
twofa_hint2|Adaugă un nivel suplimentar de securitate cu o aplicație TOTP.|Növeld a biztonságot TOTP alkalmazással.|Add an extra layer of security with a TOTP app.
twofa_setup|Adaugă această cheie în aplicația de autentificare, apoi introdu codul.|Add hozzá ezt a kulcsot a hitelesítő alkalmazáshoz, majd írd be a kódot.|Add this key to your authenticator app, then enter the code.
twofa_enable|Activează 2FA|2FA bekapcsolása|Enable 2FA
twofa_disable|Dezactivează 2FA|2FA kikapcsolása|Disable 2FA
twofa_on|2FA este activ.|A 2FA be van kapcsolva.|2FA is enabled.
my_classes_h|Clasele mele|Osztályaim|My classes
homeroom|Diriginte|Osztályfőnök|Homeroom teacher
lessons_today|Ore astăzi|Mai órák|Lessons today
to_review|De corectat|Javításra vár|To review
needs_attention|Necesită atenție|Figyelmet igényel|Needs attention
recent_entries|Intrări recente|Legutóbbi bejegyzések|Recent entries
gradebook|Catalog|Napló|Gradebook
add_grade|Adaugă notă|Jegy hozzáadása|Add grade
edit_grade|Modifică nota|Jegy módosítása|Edit grade
type|Tip|Típus|Type
weight|Pondere|Súly|Weight
comment|Comentariu|Megjegyzés|Comment
date|Data|Dátum|Date
has_thesis|Cu teză|Témazáróval|Has thesis
rules_note|Media = media aritmetică (ponderată); nota de trecere {mark}; teza contează {w}% la media semestrială.|Átlag = (súlyozott) számtani közép; elégséges: {mark}; a témazáró {w}%-ot számít a félévi átlagba.|Average = (weighted) arithmetic mean; pass mark {mark}; the thesis counts {w}% of the semester average.
edit_window_note|Notele pot fi modificate de profesor timp de {n} zile; după aceea doar administratorul.|A jegyeket a tanár {n} napig módosíthatja; utána csak az adminisztrátor.|Teachers can edit grades for {n} days; afterwards only an administrator can.
attendance_hint|Marchează doar absenții; ceilalți rămân prezenți.|Csak a hiányzókat jelöld; a többiek jelenlévők maradnak.|Mark only absentees; everyone else stays present.
subject|Materia|Tantárgy|Subject
note|Notă|Megjegyzés|Note
progress_report|Raport de progres|Fejlődési jelentés|Progress report
add_observation|Adaugă observație|Megjegyzés hozzáadása|Add observation
new_homework|Temă nouă|Új házi feladat|New homework
description|Descriere|Leírás|Description
add_to_gradebook|Adaugă și în catalog|Felvétel a naplóba is|Also add to gradebook
schedule_test|Programează test|Dolgozat kiírása|Schedule test
exam_rule|Maxim o lucrare scrisă pe zi pentru fiecare clasă.|Osztályonként naponta legfeljebb egy írásbeli dolgozat.|At most one written test per class and day.
exam_weekend|Testele nu pot fi în weekend.|Hétvégére nem írható ki dolgozat.|Tests cannot be scheduled on weekends.
exam_conflict|Clasa are deja o lucrare scrisă în acea zi.|Az osztálynak már van írásbeli dolgozata aznap.|The class already has a written test that day.
add_material|Adaugă material|Tananyag hozzáadása|Add material
class_statistics|Statistici clasă|Osztálystatisztika|Class statistics
class_avg|Media clasei|Osztályátlag|Class average
pass_rate|Promovabilitate|Átmenési arány|Pass rate
student_progress|Progresul elevilor|Diákok fejlődése|Student progress
add_user|Adaugă utilizator|Felhasználó hozzáadása|Add user
first_name|Prenume|Keresztnév|First name
last_name|Nume|Vezetéknév|Last name
name|Nume|Név|Name
credentials_once|Date de autentificare temporare (afișate o singură dată):|Ideiglenes belépési adatok (csak egyszer látható):|Temporary credentials (shown once):
temp_pw_note|Se generează o parolă temporară; utilizatorul o poate schimba din setări.|Ideiglenes jelszó készül; a felhasználó a beállításokban módosíthatja.|A temporary password is generated; the user can change it in settings.
reset_pw|Resetează parola|Jelszó visszaállítása|Reset password
activate|Activează|Aktiválás|Activate
deactivate|Dezactivează|Deaktiválás|Deactivate
active|Activ|Aktív|Active
link_parent|Asociază părinte cu elev|Szülő és diák összekapcsolása|Link parent to student
link|Asociază|Összekapcsolás|Link
children|Copii|Gyermekek|Children
new_class|Clasă nouă|Új osztály|New class
grade_level|Nivel|Évfolyam|Grade level
academic_year|An școlar|Tanév|Academic year
academic_years|Ani școlari|Tanévek|Academic years
assign|Atribuie|Hozzárendel|Assign
enroll|Înscrie|Beiratkoztat|Enroll
add_subject|Adaugă materie|Tantárgy hozzáadása|Add subject
color|Culoare|Szín|Color
start|Început|Kezdet|Start
end|Sfârșit|Vége|End
time|Ora|Idő|Time
room|Sala|Terem|Room
add_lesson|Adaugă oră|Óra hozzáadása|Add lesson
tt_no_teacher|Materia nu are profesor atribuit la această clasă.|A tantárgyhoz nincs tanár rendelve ennél az osztálynál.|This subject has no teacher assigned for the class.
tt_slot_taken|Intervalul este deja ocupat pentru această clasă.|Ez az időpont már foglalt az osztálynál.|That slot is already taken for this class.
tt_teacher_busy|Profesorul are altă oră în acest interval.|A tanárnak ekkor másik órája van.|The teacher already has a lesson at that time.
tt_room_busy|Sala este ocupată în acest interval.|A terem ekkor foglalt.|The room is occupied at that time.
upload_document|Încarcă document|Dokumentum feltöltése|Upload document
for_student|Pentru elev|Diáknak|For student
analytics_note|Mediile din grafice sunt medii simple ale notelor; cifrele oficiale se află în rapoarte.|A grafikonok egyszerű jegyátlagokat mutatnak; a hivatalos adatok a jelentésekben vannak.|Chart averages are simple means of grades; official figures are in the reports.
class_comparison|Comparație între clase|Osztályok összehasonlítása|Class comparison
subject_performance|Performanță pe materii|Tantárgyi teljesítmény|Subject performance
attendance_by_month|Absențe pe luni|Hiányzások havonta|Attendance by month
class_report|Raport pe clase|Osztályjelentés|Class report
official_report|Raport oficial al școlii|Hivatalos iskolai jelentés|Official school report
report_card|Fișă de situație școlară|Tanulói értesítő|Report card
audit_note|Toate modificările importante sunt înregistrate aici.|Minden fontos módosítás itt kerül rögzítésre.|Every important change is recorded here.
action|Acțiune|Művelet|Action
details|Detalii|Részletek|Details
quick_actions|Acțiuni rapide|Gyors műveletek|Quick actions
grades_week|Note în ultimele 7 zile|Jegyek az elmúlt 7 napban|Grades in the last 7 days
absences_week|Absențe în ultimele 7 zile|Hiányzások az elmúlt 7 napban|Absences in the last 7 days
school_profile|Profilul școlii|Iskolaprofil|School profile
city|Localitate|Település|City
permissions|Permisiuni|Jogosultságok|Permissions
rule_teachers_can_delete|Profesorii pot șterge note|A tanárok törölhetnek jegyeket|Teachers can delete grades
rule_parents_can_message_teachers|Părinții pot scrie profesorilor|A szülők írhatnak a tanároknak|Parents can message teachers
rule_students_can_message_teachers|Elevii pot scrie profesorilor lor|A diákok írhatnak a tanáraiknak|Students can message their teachers
rule_students_can_message_students|Elevii pot scrie altor elevi|A diákok írhatnak más diákoknak|Students can message other students
rule_edit_window_days|Zile în care profesorul poate modifica o notă|Napok, ameddig a tanár módosíthat egy jegyet|Days a teacher may edit a grade
grading_rules|Reguli de notare|Értékelési szabályok|Grading rules
scale_min|Nota minimă|Minimum jegy|Minimum grade
scale_max|Nota maximă|Maximum jegy|Maximum grade
pass_mark|Nota de trecere|Elégséges határ|Pass mark
thesis_weight|Ponderea tezei (0–0,9)|Témazáró súlya (0–0,9)|Thesis weight (0–0.9)
semester_rounding|Rotunjire semestrială|Félévi kerekítés|Semester rounding
annual_rounding|Rotunjire anuală|Évi kerekítés|Annual rounding
round_int|Număr întreg|Egész szám|Whole number
round_2|Două zecimale|Két tizedes|Two decimals
min_grades|Număr minim de note pentru medie|Minimális jegyszám az átlaghoz|Minimum grades for an average
rules_change_note|Schimbările se aplică imediat tuturor mediilor calculate și sunt înregistrate în jurnalul de audit.|A változások azonnal érvényesek minden számított átlagra, és az auditnaplóba kerülnek.|Changes apply immediately to every computed average and are written to the audit log.
rules_invalid|Reguli invalide.|Érvénytelen szabályok.|Invalid rules.
"""
T = {}
for line in _RAW.strip().splitlines():
    k, ro, hu, en = line.split("|")
    T[k] = {"ro": ro, "hu": hu, "en": en}
