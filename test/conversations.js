// Everyday conversations as a speech recognizer hands them over: no capitals,
// no punctuation. A trailing "?" marks what a listener would hear as a question
// (the simulation strips it before "speaking" the line).
export const ENGLISH = `
good morning did you sleep well?
yes i slept okay thank you
are you hungry?
i made some rice and eggs
do you want coffee or tea?
coffee please
yes
yes but only half a cup
your appointment is on thursday at half past nine
who is driving us?
liam will pick us up at eight
did you take your medicine already?
i took the white one but not the blue one
the blue one is for after lunch
okay
okay i will remember
where did you put my glasses?
they are on the table next to the phone
can you call your sister later?
she called last night but you were asleep
what did she say?
she said the baby is walking now
that is wonderful
is she coming for christmas?
maybe but the tickets are expensive this year
how much is the ticket?
almost two thousand
how about we help her a little?
when you talk to her tell her we can help
what time is the doctor seeing us?
the doctor said to come thirty minutes early
do not forget to bring your insurance card
have a seat please the doctor will see you soon
how are you feeling today?
i feel better but my knee still hurts
does it hurt when you climb the stairs?
only in the morning
i will give you something for the pain
take one tablet twice a day after meals
should i avoid any food?
no
no just drink plenty of water
can you hear me okay?
i can read everything on my phone
which one is the new prescription?
the one with the green label
what a relief
thank you doctor
thank you
have a good day
`

export const TAGALOG = `
magandang umaga po
kumain ka na ba?
oo
oo kumain na ako kanina
gusto mo ba ng kape?
sige pero konti lang ang asukal
nasaan ang salamin ko?
nandiyan lang sa mesa katabi ng telepono
anong oras tayo aalis?
mga alas otso ng umaga
sino ang maghahatid sa atin?
si liam ang magmamaneho
uminom ka na ba ng gamot?
hindi pa mamaya pagkatapos kumain
bakit hindi pa?
sabi kasi ng doktor pagkatapos ng tanghalian
tumawag ang ate mo kagabi
ano ang sabi niya?
naglalakad na raw ang bata
nakakatuwa naman
uuwi ba sila sa pasko?
siguro pero mahal ang tiket ngayon
magkano ang tiket?
halos dalawang libo
tulungan na lang natin sila
kumusta po ang pakiramdam ninyo ngayon?
mabuti naman po pero masakit pa ang tuhod ko
masakit po ba kapag umaakyat ng hagdan?
sa umaga lang po
bibigyan ko kayo ng gamot para sa sakit
inumin po ito dalawang beses sa isang araw
may bawal po bang kainin?
wala naman po basta uminom ng maraming tubig
kailan po kami babalik?
sa susunod na linggo po
salamat po
salamat po dok
ingat po kayo
saan tayo kakain?
kahit saan basta malapit
di ba gusto mo ng sinigang?
gusto ko pero mas gusto ko ng adobo
paano pumunta doon?
diretso lang tapos kumanan ka
nandito na tayo
`

export const MIXED = `
dad ready ka na ba?
oo naka shoes na ako
yung appointment natin is at nine thirty
nasaan yung insurance card mo?
nasa wallet ko lang
okay let's go na baka ma traffic tayo
did you bring the medicine list?
nakalimutan ko sorry
okay lang pwede naman natin i text si ate
gutom ka na ba?
medyo pero after na lang ng checkup
sabi ng nurse maghintay lang daw tayo
gaano katagal?
mga fifteen minutes lang daw
do you want to sit here?
sige dito na lang tayo
ang lamig ng aircon dito
gusto mo ba ng jacket?
hindi na okay lang ako
tinatawag na yung number natin
`

// Longer, more colloquial Tagalog: po/opo, questions with and without "ba", and
// statements that merely start like questions.
export const TAGALOG_HOME = `
opo kumain na po ako kanina
kayo po kumain na ba kayo?
saan po kayo nakatira?
malapit lang po sa simbahan tapat ng tindahan ni aling nena
tay saan kayo pupunta?
bibili lang ako ng tinapay sa kanto babalik din ako agad
sino yung kausap mo kanina?
yung kapitbahay natin nagtanong tungkol sa tubig
bakit walang tubig?
may inaayos daw sila sa kabilang kalye hanggang mamayang hapon
hanggang kailan daw?
hindi ko alam kung hanggang kailan
pwede po bang makahingi ng tubig?
meron bang tao diyan?
opo
opo nandito po ako
ewan ko ba sa batang yan
paano kasi naiwan ko yung susi sa loob ng bahay
kahit ano na lang ang lutuin mo
hindi ko alam kung saan niya nilagay
ilang araw na akong inuubo kaya magpapatingin na ako
ilang taon na po kayo?
ilan sa kanila ang hindi nakarating dahil sa ulan
ano kasi medyo mahal yung isa
ano na ang nangyari sa sasakyan?
ano sabi ng doktor?
diba bukas na yung alis nila?
para saan itong gamot na ito?
ate kailan ang balik mo?
sa biyernes pa siguro kapag natapos na yung trabaho ko
kumusta na lang sa kanila
anak tulungan mo naman ako dito
ikaw anong gusto mong ulam?
taga saan po sila?
saan man tayo pumunta basta magkasama tayo
oo nga
oo nga pala may dala akong mangga para sa inyo
nasan na yung mga bata?
naglalaro sa labas kasama yung pinsan nila
pano ba buksan ito?
pindutin mo lang yung pulang buton tapos hintayin mo umilaw
hindi pwede
hindi pwede kasi may bisita tayo mamaya
magkano po lahat?
tatlong daan at limampung piso po lahat
bat ang tagal mo?
grabe ang traffic sa edsa halos dalawang oras kami
gaano po kalayo?
`

// Never used for tuning the rules — only to check they hold up on new talk.
export const TAGALOG_CHECK = `
magandang gabi po sa inyong lahat
nakauwi na ba si papa?
hindi pa po pero papunta na raw siya
anong niluluto mo?
tinola kasi umuulan at malamig ang panahon
ang bango naman
may tira pa bang kanin?
meron pa sa kaldero initin mo na lang
sino ang kasama mo kahapon sa palengke?
si tita baby tsaka yung anak niya
kailan pa sila dumating?
noong linggo pa galing silang batangas
bakit hindi mo sinabi sa akin?
nakalimutan ko po pasensya na
paano natin sila susunduin bukas?
ako na ang bahala hihiramin ko yung sasakyan ni kuya
nasaan po ang banyo?
diretso lang po tapos sa kaliwa
magkano ang pamasahe papuntang cubao?
trenta pesos lang kapag jeep
masarap ba yung cake?
oo masarap pero sobrang tamis para sa akin
gusto ninyo po bang umupo muna?
sige salamat iha
kahit sino pwedeng sumali sa laro
kung ano man ang mangyari nandito lang kami
sabi niya darating siya pero hindi ko alam kung kailan
alin dito ang sa akin?
yung may pulang takip ang sa iyo
kanino itong payong na naiwan dito?
kay lolo yata yan
kaya mo bang maglakad hanggang doon?
kaya ko pa naman dahan dahan lang tayo
lola uminom na po ba kayo ng gamot?
mamaya na pagkatapos ng balita
bukas na lang tayo mag usap pagod na ako
ang ganda ng panahon ngayon mamasyal tayo
saan mo gustong pumunta?
sa tabing dagat para makalanghap ng sariwang hangin
di ba sarado sila tuwing lunes?
`

export const parse = (text, lang) =>
  text.trim().split('\n').map(line => ({ lang, text: line.replace(/\?$/, ''), question: line.endsWith('?') }))
