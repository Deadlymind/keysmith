/**
 * Small built-in dictionaries for the password checker, each roughly ordered from most to least
 * common. They are deliberately compact: real attackers use lists with millions of entries. What
 * is on none of these lists, but reads like a word, is judged letter by letter in `letters.ts`.
 */
import { effWords } from "./eff-wordlist";
import { FAME, FILL_WORDS, MORE_ELSEWHERE, MORE_NAMES, MORE_PASSWORDS, OTHER_SCRIPTS, PHRASES, PLACES, SMALL_WORDS, SURNAMES } from "./more-words";

/** Passwords that show up at the top of leaked-password rankings year after year. */
const COMMON_PASSWORDS =
  "123456 password 123456789 12345678 12345 qwerty 1234567 111111 1234567890 123123 abc123 1234 password1 iloveyou 1q2w3e4r 000000 qwerty123 zaq12wsx dragon sunshine princess letmein 654321 monkey 1qaz2wsx 123321 qwertyuiop superman asdfghjkl " +
  "admin welcome login master hello freedom whatever qazwsx trustno1 football baseball starwars shadow michael jennifer jordan hunter buster soccer harley batman andrew tigger charlie robert thomas hockey ranger daniel george computer michelle jessica pepper zxcvbnm 555555 121212 " +
  "7777777 696969 666666 888888 112233 159753 987654321 1q2w3e 1q2w3e4r5t qwe123 asdf asdf1234 asdfgh passw0rd p@ssw0rd p@ssword password123 password12 pass1234 pass123 pass test test123 testing guest root toor administrator changeme default secret secret123 " +
  "access access14 killer maggie summer winter spring autumn flower ginger cookie banana orange chocolate cheese coffee purple silver golden diamond thunder matrix mustang corvette ferrari mercedes yamaha lakers yankees cowboys eagles steelers arsenal chelsea liverpool barcelona juventus " +
  "pokemon naruto minecraft samsung google internet computer1 nintendo playstation xbox360 iphone android dolphin tiger tigers lovely loveme lover babygirl angel angels heaven forever friends family mother father sister brother daddy mommy baby honey sweety bubbles peanut snoopy " +
  "pass@123 admin123 admin1234 root123 welcome1 welcome123 letmein1 monkey123 dragon123 qwerty1 qwerty12 abcd1234 abcdef abcdefg abcdefgh a1b2c3 a1b2c3d4 aa123456 123qwe 123abc 1234qwer 12341234 11111111 00000000 99999999 123654 147258 147258369 789456 789456123 " +
  "michael1 jordan23 hottie lovers iloveyou1 iloveu trustme nothing nopass blink182 slipknot metallica nirvana eminem rockyou hello123 hello1 cheese1 nicole ashley amanda joshua matthew anthony william justin taylor " +
  "austin jasmine hannah samantha elizabeth danielle victoria brandon tyler madison chicken london paris berlin america canada mexico india china russia brazil australia california florida texas newyork boston chicago password2 qwerty1234 zxcvbn zxcvbnm123 poiuytrewq mnbvcxz troubador correcthorsebatterystaple";

const COMMON_NAMES =
  "james mary john patricia robert jennifer michael linda william elizabeth david barbara richard susan joseph jessica thomas sarah charles karen christopher nancy daniel lisa matthew betty anthony margaret mark sandra donald ashley steven kimberly paul emily andrew donna joshua michelle " +
  "kenneth dorothy kevin carol brian amanda george melissa edward deborah ronald stephanie timothy rebecca jason sharon jeffrey laura ryan cynthia jacob kathleen gary amy nicholas shirley eric angela jonathan helen stephen anna larry brenda justin pamela scott nicole brandon emma " +
  "benjamin samantha samuel katherine gregory christine frank debra alexander rachel raymond catherine patrick carolyn jack janet dennis ruth jerry maria tyler heather aaron diane jose virginia adam julie henry joyce nathan victoria douglas olivia zachary kelly peter christina kyle " +
  "lauren walter joan ethan evelyn jeremy judith harold megan keith cheryl christian andrea roger hannah noah martha gerald jacqueline carl frances terry gloria sean ann austin teresa arthur kathryn lawrence sara jesse janice dylan jean bryan alice joe madison jordan doris billy " +
  "abigail bruce julia albert judy willie grace gabriel denise logan amber alan marilyn juan beverly wayne danielle roy theresa ralph sophia randy marie eugene diana vincent brittany russell natalie elijah isabella louis charlotte bobby rose philip alexis johnny kayla mohammed ahmed ali " +
  "omar fatima aisha muhammad hassan ibrahim yusuf carlos luis miguel pedro sofia lucia pablo diego maria anna ivan dmitri olga natasha sasha yuki hiro wei chen li ming raj priya amit anil sunita max leo oscar felix hugo emil lars sven nina lena mia zoe eva";

const COMMON_WORDS =
  "the and you that was for are with his they this have from one had word but not what all were when your can said there use each which she how their will other about out many then them these some her would make like him into time has look two more write see number way could people " +
  "than first water been call who oil its now find long down day did get come made may part love god money home life work world man men woman girl boy cat dog fish bird horse car bike house door room city town king queen prince star sun moon sky sea fire ice rain snow " +
  "wind rock gold blue red green black white pink happy lucky crazy cool super great best good bad big little small hot cold new old fast slow hard easy free open secret magic power game play player gamer music rock metal dance movie film book school college student " +
  "teacher doctor nurse police army navy soldier pilot captain master ninja pirate wizard knight warrior hunter killer monster zombie ghost demon devil angel heaven hell death blood dark light night shadow dream sleep wake food pizza burger cake candy sugar apple lemon " +
  "cherry berry mango peach grape melon rose lily daisy tree forest river lake ocean beach island mountain hill desert jungle garden farm summer winter spring monday friday sunday january february march april june july august september october november december " +
  "hello welcome goodbye please thanks sorry yes no maybe never always forever today tomorrow yesterday pass word key lock safe login user admin root guest test demo temp change email mail phone mobile office work bank card cash pay shop store";

/** What people like to use elsewhere: "password", greetings, seasons, clubs and pet names in the other languages of this app. Without accents. */
const COMMON_ELSEWHERE =
  "passwort passwort1 passwort123 kennwort hallo hallo1 hallo123 ichliebedich schatz schatzi geheim sommer herbst fruhling fruehling willkommen fussball deutschland berlin hamburg munchen muenchen bayern dortmund schalke schalke04 sonne sterne blume katze hund maus hase liebe familie mama papa montag dienstag mittwoch donnerstag freitag samstag sonntag januar februar marz maerz juni juli oktober dezember " +
  "motdepasse azerty azertyuiop azerty123 bonjour coucou soleil jetaime doudou chouchou loulou amour chocolat marseille france printemps hiver automne bienvenue lapin chien toulouse lyon " +
  "contrasena contrasena1 hola hola123 teamo tequiero amor estrella bonita mariposa corazon princesa realmadrid espana verano invierno otono primavera bienvenido clave familia gato perro " +
  "ciao ciao123 amore tiamo amoremio napoli milano roma inter italia estate inverno autunno cioccolato farfalla stella benvenuto segreto principessa " +
  "senha senha123 brasil flamengo corinthians palmeiras santos benfica portugal lisboa sporting verao inverno outono cachorro deus jesus bemvindo felicidade estrela " +
  "wachtwoord welkom welkom01 ajax feyenoord amsterdam nederland zomer lente herfst liefde haslo haslo123 polska kochanie kocham misiek kacper lukasz maciek wiosna lato jesien zima " +
  "sifre parola galatasaray fenerbahce besiktas trabzonspor turkiye istanbul canim askim seniseviyorum sayang bismillah indonesia cinta rahasia doraemon kucing anhyeuem matkhau yeuem vietnam " +
  "woaini 5201314 1314520 a5201314 wodemima sakura arigato nihon tokyo aishiteru saranghae hanguk bharat krishna ganesh omsairam bangladesh pakistan allah lahore karachi habibi habibti " +
  "privet parol lubov rossiya moskva spartak zenit solnce kotik пароль привет любовь йцукен наташа марина солнышко россия москва привіт кохання україна київ";

export type ListId = "passwords" | "phrases" | "names" | "words" | "eff";

export interface Entry {
  list: ListId;
  /** What it costs to come across this entry in a list that begins with the most common ones. */
  bits: number;
}

/** Examples of how words are built: in English, and in the languages and names of everybody else. */
export const examples = (): string[][] => [
  [...COMMON_WORDS.split(" "), ...effWords()],
  [COMMON_ELSEWHERE, MORE_ELSEWHERE, FILL_WORDS, COMMON_NAMES, MORE_NAMES, SURNAMES, PLACES].join(" ").split(" "),
];

/** Words of one and two letters. */
export const SMALL: ReadonlySet<string> = new Set(SMALL_WORDS.split(" ").filter(Boolean));

let cached: Map<string, Entry> | null = null;

/** Every entry of the built-in lists with its price, built on first use. */
export function dictionary(): Map<string, Entry> {
  if (cached) return cached;
  const all = new Map<string, Entry>();
  const passwords = new Set(`${COMMON_PASSWORDS} ${MORE_PASSWORDS}`.split(" "));
  /** `before`: how many guesses somebody has spent when it is the turn of this list. */
  const add = (list: ListId, words: Iterable<string>, before: number) => {
    let rank = 0;
    for (const word of words) {
      if (word === "") continue;
      rank += 1;
      const bits = Math.max(Math.log2(before + rank), 1);
      if ((all.get(word)?.bits ?? Infinity) > bits) all.set(word, { list, bits });
    }
  };
  add("passwords", passwords, 0);
  add("phrases", PHRASES.split(" "), passwords.size);
  add("words", `${COMMON_WORDS} ${COMMON_ELSEWHERE} ${OTHER_SCRIPTS}`.split(" "), passwords.size);
  for (const list of [FILL_WORDS, MORE_ELSEWHERE]) add("words", list.split(" "), passwords.size);
  add("names", `${COMMON_NAMES} ${MORE_NAMES}`.split(" "), passwords.size);
  for (const list of [SURNAMES, PLACES, FAME]) add("names", list.split(" "), passwords.size);
  // The EFF list is alphabetical, not ordered by frequency, so every word gets the same price.
  const bits = Math.log2(effWords().length);
  for (const word of effWords()) if (!all.has(word)) all.set(word, { list: "eff", bits });
  cached = all;
  return all;
}
