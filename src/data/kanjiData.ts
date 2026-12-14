import { KanjiEntry } from '../types/game';

// Internal curriculum mapping from raw level code and lesson to Step (2-15)
export const BOOK_CODE_MAP: Record<string, string> = {
  入門: 'A1',
  初級1: 'A2-1',
  初級2: 'A2-2',
  A1: 'A1',
  'A2-1': 'A2-1',
  'A2-2': 'A2-2',
};

export const CURRICULUM_STEP_MAP: Record<string, Record<number, number>> = {
  "A1": {
    "1": 2,
    "2": 2,
    "3": 2,
    "4": 2,
    "5": 4,
    "6": 5,
    "7": 2,
    "8": 3,
    "9": 3,
    "10": 3,
    "11": 4,
    "12": 4,
    "13": 6,
    "14": 6,
    "15": 5,
    "16": 5,
    "17": 6,
    "18": 6
  },
  "A2-1": {
    "1": 7,
    "2": 7,
    "3": 7,
    "4": 7,
    "5": 8,
    "6": 8,
    "7": 8,
    "8": 8,
    "9": 15,
    "10": 15,
    "11": 9,
    "12": 9,
    "13": 11,
    "14": 11,
    "15": 14,
    "16": 14,
    "17": 11,
    "18": 11
  },
  "A2-2": {
    "2": 11,
    "3": 9,
    "4": 9,
    "5": 10,
    "6": 10,
    "7": 12,
    "8": 12,
    "9": 12,
    "10": 12,
    "13": 13,
    "14": 13,
    "15": 14,
    "16": 14,
    "17": 15,
    "18": 15
  }
};

export function resolveStepFromBookAndLesson(rawBook: string, lesson: number): number {
  const normalizedCode = BOOK_CODE_MAP[rawBook.trim()] ?? rawBook.trim();
  const lessonMap = CURRICULUM_STEP_MAP[normalizedCode];
  if (lessonMap && lessonMap[lesson] !== undefined) {
    return lessonMap[lesson];
  }
  if (normalizedCode === 'A1') {
    if (lesson <= 4) return 2;
    if (lesson <= 10) return 3;
    if (lesson <= 12) return 4;
    if (lesson <= 16) return 5;
    return 6;
  }
  if (normalizedCode === 'A2-1') {
    if (lesson <= 4) return 7;
    if (lesson <= 8) return 8;
    if (lesson <= 12) return 9;
    return 11;
  }
  if (normalizedCode === 'A2-2') {
    if (lesson <= 4) return 9;
    if (lesson <= 6) return 10;
    if (lesson <= 10) return 12;
    if (lesson <= 14) return 13;
    if (lesson <= 16) return 14;
    return 15;
  }
  return Math.max(2, Math.min(15, lesson || 2));
}

export const DEFAULT_KANJI_DATASET: KanjiEntry[] = [
  {
    "id": 1,
    "kanji": "名",
    "kanjiReading": "な",
    "word": "名前",
    "wordReading": "なまえ",
    "status": "初出",
    "step": 2,
    "lesson": 3
  },
  {
    "id": 2,
    "kanji": "名",
    "kanjiReading": "メイ",
    "word": "氏名",
    "wordReading": "しめい",
    "status": "再出",
    "step": 11,
    "lesson": 14
  },
  {
    "id": 3,
    "kanji": "前",
    "kanjiReading": "まえ",
    "word": "名前",
    "wordReading": "なまえ",
    "status": "初出",
    "step": 2,
    "lesson": 3
  },
  {
    "id": 4,
    "kanji": "前",
    "kanjiReading": "まえ",
    "word": "前",
    "wordReading": "まえ",
    "status": "再出",
    "step": 6,
    "lesson": 14
  },
  {
    "id": 5,
    "kanji": "前",
    "kanjiReading": "ゼン",
    "word": "午前",
    "wordReading": "ごぜん",
    "status": "再出",
    "step": 15,
    "lesson": 10
  },
  {
    "id": 6,
    "kanji": "国",
    "kanjiReading": "くに",
    "word": "国",
    "wordReading": "くに",
    "status": "初出",
    "step": 2,
    "lesson": 3
  },
  {
    "id": 7,
    "kanji": "国",
    "kanjiReading": "コク",
    "word": "国際交流",
    "wordReading": "こくさいこうりゅう",
    "status": "再出",
    "step": 12,
    "lesson": 8
  },
  {
    "id": 8,
    "kanji": "国",
    "kanjiReading": "コク",
    "word": "外国",
    "wordReading": "がいこく",
    "status": "再出",
    "step": 13,
    "lesson": 14
  },
  {
    "id": 9,
    "kanji": "私",
    "kanjiReading": "わたし",
    "word": "私",
    "wordReading": "わたし",
    "status": "初出",
    "step": 2,
    "lesson": 3
  },
  {
    "id": 10,
    "kanji": "父",
    "kanjiReading": "ちち",
    "word": "父",
    "wordReading": "ちち",
    "status": "初出",
    "step": 2,
    "lesson": 4
  },
  {
    "id": 11,
    "kanji": "父",
    "kanjiReading": "*特別な読み方",
    "word": "お父さん",
    "wordReading": "おとうさん",
    "status": "再出",
    "step": 11,
    "lesson": 17
  },
  {
    "id": 12,
    "kanji": "母",
    "kanjiReading": "はは",
    "word": "母",
    "wordReading": "はは",
    "status": "初出",
    "step": 2,
    "lesson": 4
  },
  {
    "id": 13,
    "kanji": "母",
    "kanjiReading": "*特別な読み方",
    "word": "お母さん",
    "wordReading": "おかあさん",
    "status": "再出",
    "step": 11,
    "lesson": 17
  },
  {
    "id": 14,
    "kanji": "子",
    "kanjiReading": "こ",
    "word": "子ども",
    "wordReading": "こども",
    "status": "初出",
    "step": 2,
    "lesson": 4
  },
  {
    "id": 15,
    "kanji": "子",
    "kanjiReading": "こ",
    "word": "男の子",
    "wordReading": "おとこのこ",
    "status": "再出",
    "step": 11,
    "lesson": 18
  },
  {
    "id": 16,
    "kanji": "子",
    "kanjiReading": "こ",
    "word": "女の子",
    "wordReading": "おんなのこ",
    "status": "再出",
    "step": 11,
    "lesson": 18
  },
  {
    "id": 17,
    "kanji": "日",
    "kanjiReading": "*特別な読み方",
    "word": "日本",
    "wordReading": "にほん",
    "status": "初出",
    "step": 2,
    "lesson": 4
  },
  {
    "id": 18,
    "kanji": "日",
    "kanjiReading": "ひ／び",
    "word": "～曜日",
    "wordReading": "～ようび",
    "status": "再出",
    "step": 3,
    "lesson": 9
  },
  {
    "id": 19,
    "kanji": "日",
    "kanjiReading": "ニチ",
    "word": "～日",
    "wordReading": "～にち",
    "status": "再出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 20,
    "kanji": "日",
    "kanjiReading": "*特別な読み方",
    "word": "今日",
    "wordReading": "きょう",
    "status": "再出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 21,
    "kanji": "日",
    "kanjiReading": "*特別な読み方",
    "word": "日本語",
    "wordReading": "にほんご",
    "status": "再出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 22,
    "kanji": "日",
    "kanjiReading": "*特別な読み方",
    "word": "昨日",
    "wordReading": "きのう",
    "status": "再出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 23,
    "kanji": "日",
    "kanjiReading": "*特別な読み方",
    "word": "明日",
    "wordReading": "あした",
    "status": "再出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 24,
    "kanji": "日",
    "kanjiReading": "ニチ",
    "word": "毎日",
    "wordReading": "まいにち",
    "status": "再出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 25,
    "kanji": "日",
    "kanjiReading": "ひ／び",
    "word": "誕生日",
    "wordReading": "たんじょうび",
    "status": "再出",
    "step": 11,
    "lesson": 18
  },
  {
    "id": 26,
    "kanji": "本",
    "kanjiReading": "ホン",
    "word": "日本",
    "wordReading": "にほん",
    "status": "初出",
    "step": 2,
    "lesson": 4
  },
  {
    "id": 27,
    "kanji": "本",
    "kanjiReading": "ホン",
    "word": "本",
    "wordReading": "ほん",
    "status": "再出",
    "step": 4,
    "lesson": 11
  },
  {
    "id": 28,
    "kanji": "本",
    "kanjiReading": "ホン",
    "word": "日本語",
    "wordReading": "にほんご",
    "status": "再出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 29,
    "kanji": "水",
    "kanjiReading": "みず",
    "word": "水",
    "wordReading": "みず",
    "status": "初出",
    "step": 4,
    "lesson": 5
  },
  {
    "id": 30,
    "kanji": "水",
    "kanjiReading": "スイ",
    "word": "水",
    "wordReading": "すい",
    "status": "再出",
    "step": 3,
    "lesson": 9
  },
  {
    "id": 31,
    "kanji": "水",
    "kanjiReading": "スイ",
    "word": "水道",
    "wordReading": "すいどう",
    "status": "再出",
    "step": 12,
    "lesson": 7
  },
  {
    "id": 32,
    "kanji": "食",
    "kanjiReading": "た（べる）",
    "word": "食べます",
    "wordReading": "たべます",
    "status": "初出",
    "step": 4,
    "lesson": 5
  },
  {
    "id": 33,
    "kanji": "食",
    "kanjiReading": "ショク",
    "word": "食堂",
    "wordReading": "しょくどう",
    "status": "再出",
    "step": 8,
    "lesson": 5
  },
  {
    "id": 34,
    "kanji": "食",
    "kanjiReading": "ショク",
    "word": "食事",
    "wordReading": "しょくじ",
    "status": "再出",
    "step": 8,
    "lesson": 8
  },
  {
    "id": 35,
    "kanji": "飲",
    "kanjiReading": "の（む）",
    "word": "飲みます",
    "wordReading": "のみます",
    "status": "初出",
    "step": 4,
    "lesson": 5
  },
  {
    "id": 36,
    "kanji": "飲",
    "kanjiReading": "の（む）",
    "word": "飲み物",
    "wordReading": "のみもの",
    "status": "再出",
    "step": 9,
    "lesson": 11
  },
  {
    "id": 37,
    "kanji": "魚",
    "kanjiReading": "さかな",
    "word": "魚",
    "wordReading": "さかな",
    "status": "初出",
    "step": 5,
    "lesson": 6
  },
  {
    "id": 38,
    "kanji": "肉",
    "kanjiReading": "ニク",
    "word": "肉",
    "wordReading": "にく",
    "status": "初出",
    "step": 5,
    "lesson": 6
  },
  {
    "id": 39,
    "kanji": "肉",
    "kanjiReading": "ニク",
    "word": "牛肉",
    "wordReading": "ぎゅうにく",
    "status": "再出",
    "step": 9,
    "lesson": 11
  },
  {
    "id": 40,
    "kanji": "肉",
    "kanjiReading": "ニク",
    "word": "豚肉",
    "wordReading": "ぶたにく",
    "status": "再出",
    "step": 9,
    "lesson": 11
  },
  {
    "id": 41,
    "kanji": "好",
    "kanjiReading": "す（き）",
    "word": "好き（な）",
    "wordReading": "すき（な）",
    "status": "初出",
    "step": 5,
    "lesson": 6
  },
  {
    "id": 42,
    "kanji": "家",
    "kanjiReading": "いえ",
    "word": "家",
    "wordReading": "いえ",
    "status": "初出",
    "step": 2,
    "lesson": 7
  },
  {
    "id": 43,
    "kanji": "家",
    "kanjiReading": "カ",
    "word": "家族",
    "wordReading": "かぞく",
    "status": "再出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 44,
    "kanji": "新",
    "kanjiReading": "あたら（しい）",
    "word": "新しい",
    "wordReading": "あたらしい",
    "status": "初出",
    "step": 2,
    "lesson": 7
  },
  {
    "id": 45,
    "kanji": "広",
    "kanjiReading": "ひろ（い）",
    "word": "広い",
    "wordReading": "ひろい",
    "status": "初出",
    "step": 2,
    "lesson": 7
  },
  {
    "id": 46,
    "kanji": "広",
    "kanjiReading": "ひろ（い）",
    "word": "広場",
    "wordReading": "ひろば",
    "status": "再出",
    "step": 12,
    "lesson": 7
  },
  {
    "id": 47,
    "kanji": "古",
    "kanjiReading": "ふる（い）",
    "word": "古い",
    "wordReading": "ふるい",
    "status": "初出",
    "step": 2,
    "lesson": 7
  },
  {
    "id": 48,
    "kanji": "上",
    "kanjiReading": "うえ",
    "word": "上",
    "wordReading": "うえ",
    "status": "初出",
    "step": 3,
    "lesson": 8
  },
  {
    "id": 49,
    "kanji": "上",
    "kanjiReading": "ジョウ",
    "word": "上手（な）",
    "wordReading": "じょうず（な）",
    "status": "再出",
    "step": 11,
    "lesson": 2
  },
  {
    "id": 50,
    "kanji": "上",
    "kanjiReading": "ジョウ",
    "word": "～以上",
    "wordReading": "～いじょう",
    "status": "再出",
    "step": 12,
    "lesson": 7
  },
  {
    "id": 51,
    "kanji": "下",
    "kanjiReading": "した",
    "word": "下",
    "wordReading": "した",
    "status": "初出",
    "step": 3,
    "lesson": 8
  },
  {
    "id": 52,
    "kanji": "中",
    "kanjiReading": "なか",
    "word": "中",
    "wordReading": "なか",
    "status": "初出",
    "step": 3,
    "lesson": 8
  },
  {
    "id": 53,
    "kanji": "中",
    "kanjiReading": "チュウ",
    "word": "中止",
    "wordReading": "ちゅうし",
    "status": "再出",
    "step": 12,
    "lesson": 7
  },
  {
    "id": 54,
    "kanji": "月",
    "kanjiReading": "ゲツ",
    "word": "月",
    "wordReading": "げつ",
    "status": "初出",
    "step": 3,
    "lesson": 9
  },
  {
    "id": 55,
    "kanji": "月",
    "kanjiReading": "ガツ",
    "word": "～月",
    "wordReading": "～がつ",
    "status": "再出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 56,
    "kanji": "月",
    "kanjiReading": "ゲツ",
    "word": "今月",
    "wordReading": "こんげつ",
    "status": "再出",
    "step": 12,
    "lesson": 7
  },
  {
    "id": 57,
    "kanji": "月",
    "kanjiReading": "ガツ",
    "word": "正月",
    "wordReading": "しょうがつ",
    "status": "再出",
    "step": 12,
    "lesson": 9
  },
  {
    "id": 58,
    "kanji": "火",
    "kanjiReading": "カ",
    "word": "火",
    "wordReading": "か",
    "status": "初出",
    "step": 3,
    "lesson": 9
  },
  {
    "id": 59,
    "kanji": "木",
    "kanjiReading": "もく",
    "word": "木",
    "wordReading": "もく",
    "status": "初出",
    "step": 3,
    "lesson": 9
  },
  {
    "id": 60,
    "kanji": "金",
    "kanjiReading": "キン",
    "word": "金",
    "wordReading": "きん",
    "status": "初出",
    "step": 3,
    "lesson": 9
  },
  {
    "id": 61,
    "kanji": "金",
    "kanjiReading": "かね",
    "word": "お金",
    "wordReading": "おかね",
    "status": "再出",
    "step": 8,
    "lesson": 8
  },
  {
    "id": 62,
    "kanji": "金",
    "kanjiReading": "キン",
    "word": "料金",
    "wordReading": "りょうきん",
    "status": "再出",
    "step": 13,
    "lesson": 13
  },
  {
    "id": 63,
    "kanji": "土",
    "kanjiReading": "ド",
    "word": "土",
    "wordReading": "ど",
    "status": "初出",
    "step": 3,
    "lesson": 9
  },
  {
    "id": 64,
    "kanji": "曜",
    "kanjiReading": "ヨウ",
    "word": "～曜日",
    "wordReading": "～ようび",
    "status": "初出",
    "step": 3,
    "lesson": 9
  },
  {
    "id": 65,
    "kanji": "朝",
    "kanjiReading": "あさ",
    "word": "朝",
    "wordReading": "あさ",
    "status": "初出",
    "step": 3,
    "lesson": 10
  },
  {
    "id": 66,
    "kanji": "昼",
    "kanjiReading": "ひる",
    "word": "昼",
    "wordReading": "ひる",
    "status": "初出",
    "step": 3,
    "lesson": 10
  },
  {
    "id": 67,
    "kanji": "夜",
    "kanjiReading": "よる",
    "word": "夜",
    "wordReading": "よる",
    "status": "初出",
    "step": 3,
    "lesson": 10
  },
  {
    "id": 68,
    "kanji": "時",
    "kanjiReading": "ジ",
    "word": "～時",
    "wordReading": "～じ",
    "status": "初出",
    "step": 3,
    "lesson": 10
  },
  {
    "id": 69,
    "kanji": "時",
    "kanjiReading": "ジ",
    "word": "時間",
    "wordReading": "じかん",
    "status": "再出",
    "step": 8,
    "lesson": 7
  },
  {
    "id": 70,
    "kanji": "時",
    "kanjiReading": "*特別な読み方",
    "word": "時計",
    "wordReading": "とけい",
    "status": "再出",
    "step": 11,
    "lesson": 18
  },
  {
    "id": 71,
    "kanji": "分",
    "kanjiReading": "フン／ブン／プン",
    "word": "～分",
    "wordReading": "～ふん",
    "status": "初出",
    "step": 3,
    "lesson": 10
  },
  {
    "id": 72,
    "kanji": "分",
    "kanjiReading": "ブン",
    "word": "自分",
    "wordReading": "じぶん",
    "status": "再出",
    "step": 12,
    "lesson": 10
  },
  {
    "id": 73,
    "kanji": "分",
    "kanjiReading": "わ（ける）",
    "word": "分ける",
    "wordReading": "わける",
    "status": "再出",
    "step": 14,
    "lesson": 15
  },
  {
    "id": 74,
    "kanji": "半",
    "kanjiReading": "ハン",
    "word": "～半",
    "wordReading": "～はん",
    "status": "初出",
    "step": 3,
    "lesson": 10
  },
  {
    "id": 75,
    "kanji": "枚",
    "kanjiReading": "マイ",
    "word": "～枚",
    "wordReading": "～まい",
    "status": "初出",
    "step": 3,
    "lesson": 10
  },
  {
    "id": 76,
    "kanji": "読",
    "kanjiReading": "よ（む）",
    "word": "読みます",
    "wordReading": "よみます",
    "status": "初出",
    "step": 4,
    "lesson": 11
  },
  {
    "id": 77,
    "kanji": "聞",
    "kanjiReading": "き（く）",
    "word": "聞きます",
    "wordReading": "ききます",
    "status": "初出",
    "step": 4,
    "lesson": 11
  },
  {
    "id": 78,
    "kanji": "見",
    "kanjiReading": "み（る）",
    "word": "見ます",
    "wordReading": "みます",
    "status": "初出",
    "step": 4,
    "lesson": 11
  },
  {
    "id": 79,
    "kanji": "友",
    "kanjiReading": "とも",
    "word": "友だち",
    "wordReading": "ともだち",
    "status": "初出",
    "step": 4,
    "lesson": 11
  },
  {
    "id": 80,
    "kanji": "何",
    "kanjiReading": "なに",
    "word": "何",
    "wordReading": "なに",
    "status": "初出",
    "step": 4,
    "lesson": 11
  },
  {
    "id": 81,
    "kanji": "年",
    "kanjiReading": "ネン",
    "word": "～年",
    "wordReading": "～ねん",
    "status": "初出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 82,
    "kanji": "年",
    "kanjiReading": "ネン",
    "word": "去年",
    "wordReading": "きょねん",
    "status": "再出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 83,
    "kanji": "年",
    "kanjiReading": "ネン",
    "word": "来年",
    "wordReading": "らいねん",
    "status": "再出",
    "step": 12,
    "lesson": 8
  },
  {
    "id": 84,
    "kanji": "年",
    "kanjiReading": "とし",
    "word": "今年",
    "wordReading": "ことし",
    "status": "再出",
    "step": 12,
    "lesson": 9
  },
  {
    "id": 85,
    "kanji": "年",
    "kanjiReading": "ネン",
    "word": "昨年",
    "wordReading": "さくねん",
    "status": "再出",
    "step": 12,
    "lesson": 9
  },
  {
    "id": 86,
    "kanji": "年",
    "kanjiReading": "とし",
    "word": "毎年",
    "wordReading": "まいとし",
    "status": "再出",
    "step": 12,
    "lesson": 9
  },
  {
    "id": 87,
    "kanji": "今",
    "kanjiReading": "*特別な読み方",
    "word": "今日",
    "wordReading": "きょう",
    "status": "初出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 88,
    "kanji": "今",
    "kanjiReading": "コン",
    "word": "今週",
    "wordReading": "こんしゅう",
    "status": "再出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 89,
    "kanji": "今",
    "kanjiReading": "コン",
    "word": "今度",
    "wordReading": "こんど",
    "status": "再出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 90,
    "kanji": "今",
    "kanjiReading": "いま",
    "word": "今",
    "wordReading": "いま",
    "status": "再出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 91,
    "kanji": "今",
    "kanjiReading": "コン",
    "word": "今月",
    "wordReading": "こんげつ",
    "status": "再出",
    "step": 12,
    "lesson": 7
  },
  {
    "id": 92,
    "kanji": "今",
    "kanjiReading": "*特別な読み方",
    "word": "今年",
    "wordReading": "ことし",
    "status": "再出",
    "step": 12,
    "lesson": 9
  },
  {
    "id": 93,
    "kanji": "週",
    "kanjiReading": "シュウ",
    "word": "今週",
    "wordReading": "こんしゅう",
    "status": "初出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 94,
    "kanji": "週",
    "kanjiReading": "シュウ",
    "word": "来週",
    "wordReading": "らいしゅう",
    "status": "再出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 95,
    "kanji": "週",
    "kanjiReading": "シュウ",
    "word": "先週",
    "wordReading": "せんしゅう",
    "status": "再出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 96,
    "kanji": "週",
    "kanjiReading": "シュウ",
    "word": "週末",
    "wordReading": "しゅうまつ",
    "status": "再出",
    "step": 10,
    "lesson": 6
  },
  {
    "id": 97,
    "kanji": "度",
    "kanjiReading": "ド",
    "word": "今度",
    "wordReading": "こんど",
    "status": "初出",
    "step": 4,
    "lesson": 12
  },
  {
    "id": 98,
    "kanji": "度",
    "kanjiReading": "ド",
    "word": "温度",
    "wordReading": "おんど",
    "status": "再出",
    "step": 14,
    "lesson": 15
  },
  {
    "id": 99,
    "kanji": "東",
    "kanjiReading": "ひがし",
    "word": "東",
    "wordReading": "ひがし",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 100,
    "kanji": "東",
    "kanjiReading": "トウ",
    "word": "東京",
    "wordReading": "とうきょう",
    "status": "再出",
    "step": 10,
    "lesson": 5
  },
  {
    "id": 101,
    "kanji": "西",
    "kanjiReading": "にし",
    "word": "西",
    "wordReading": "にし",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 102,
    "kanji": "南",
    "kanjiReading": "みなみ",
    "word": "南",
    "wordReading": "みなみ",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 103,
    "kanji": "北",
    "kanjiReading": "きた",
    "word": "北",
    "wordReading": "きた",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 104,
    "kanji": "会",
    "kanjiReading": "カイ",
    "word": "会社",
    "wordReading": "かいしゃ",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 105,
    "kanji": "会",
    "kanjiReading": "あ（う）",
    "word": "会います",
    "wordReading": "あいます",
    "status": "再出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 106,
    "kanji": "会",
    "kanjiReading": "カイ",
    "word": "会計",
    "wordReading": "かいけい",
    "status": "再出",
    "step": 9,
    "lesson": 3
  },
  {
    "id": 107,
    "kanji": "会",
    "kanjiReading": "カイ",
    "word": "会場",
    "wordReading": "かいじょう",
    "status": "再出",
    "step": 12,
    "lesson": 8
  },
  {
    "id": 108,
    "kanji": "社",
    "kanjiReading": "シャ",
    "word": "会社",
    "wordReading": "かいしゃ",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 109,
    "kanji": "社",
    "kanjiReading": "シャ／ジャ",
    "word": "神社",
    "wordReading": "じんじゃ",
    "status": "再出",
    "step": 8,
    "lesson": 6
  },
  {
    "id": 110,
    "kanji": "来",
    "kanjiReading": "く（る）／き（ます）",
    "word": "来ます",
    "wordReading": "きます",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 111,
    "kanji": "来",
    "kanjiReading": "ライ",
    "word": "来週",
    "wordReading": "らいしゅう",
    "status": "再出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 112,
    "kanji": "来",
    "kanjiReading": "ライ",
    "word": "来年",
    "wordReading": "らいねん",
    "status": "再出",
    "step": 12,
    "lesson": 8
  },
  {
    "id": 113,
    "kanji": "行",
    "kanjiReading": "い（く）",
    "word": "行きます",
    "wordReading": "いきます",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 114,
    "kanji": "行",
    "kanjiReading": "コウ",
    "word": "旅行します",
    "wordReading": "りょこうします",
    "status": "再出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 115,
    "kanji": "行",
    "kanjiReading": "コウ",
    "word": "銀行",
    "wordReading": "ぎんこう",
    "status": "再出",
    "step": 8,
    "lesson": 6
  },
  {
    "id": 116,
    "kanji": "行",
    "kanjiReading": "い（く）",
    "word": "持って行く",
    "wordReading": "もっていく",
    "status": "再出",
    "step": 9,
    "lesson": 11
  },
  {
    "id": 117,
    "kanji": "乗",
    "kanjiReading": "の（る）",
    "word": "乗ります",
    "wordReading": "のります",
    "status": "初出",
    "step": 6,
    "lesson": 13
  },
  {
    "id": 118,
    "kanji": "大",
    "kanjiReading": "おお（きい）",
    "word": "大きい",
    "wordReading": "おおきい",
    "status": "初出",
    "step": 6,
    "lesson": 14
  },
  {
    "id": 119,
    "kanji": "大",
    "kanjiReading": "ダイ",
    "word": "大学",
    "wordReading": "だいがく",
    "status": "再出",
    "step": 15,
    "lesson": 9
  },
  {
    "id": 120,
    "kanji": "大",
    "kanjiReading": "*特別な読み方",
    "word": "大人",
    "wordReading": "おとな",
    "status": "再出",
    "step": 12,
    "lesson": 9
  },
  {
    "id": 121,
    "kanji": "大",
    "kanjiReading": "タイ",
    "word": "大切（な）",
    "wordReading": "たいせつ（な）",
    "status": "再出",
    "step": 14,
    "lesson": 16
  },
  {
    "id": 122,
    "kanji": "大",
    "kanjiReading": "タイ",
    "word": "大変（な）",
    "wordReading": "たいへん（な）",
    "status": "再出",
    "step": 15,
    "lesson": 17
  },
  {
    "id": 123,
    "kanji": "小",
    "kanjiReading": "ちい（さい）",
    "word": "小さい",
    "wordReading": "ちいさい",
    "status": "初出",
    "step": 6,
    "lesson": 14
  },
  {
    "id": 124,
    "kanji": "高",
    "kanjiReading": "たか（い）",
    "word": "高い",
    "wordReading": "たかい",
    "status": "初出",
    "step": 6,
    "lesson": 14
  },
  {
    "id": 125,
    "kanji": "高",
    "kanjiReading": "コウ",
    "word": "高校",
    "wordReading": "こうこう",
    "status": "再出",
    "step": 15,
    "lesson": 9
  },
  {
    "id": 126,
    "kanji": "低",
    "kanjiReading": "ひく（い）",
    "word": "低い",
    "wordReading": "ひくい",
    "status": "初出",
    "step": 6,
    "lesson": 14
  },
  {
    "id": 127,
    "kanji": "後",
    "kanjiReading": "うし（ろ）",
    "word": "後ろ",
    "wordReading": "うしろ",
    "status": "初出",
    "step": 6,
    "lesson": 14
  },
  {
    "id": 128,
    "kanji": "後",
    "kanjiReading": "ゴ",
    "word": "午後",
    "wordReading": "ごご",
    "status": "再出",
    "step": 15,
    "lesson": 10
  },
  {
    "id": 129,
    "kanji": "横",
    "kanjiReading": "よこ",
    "word": "横",
    "wordReading": "よこ",
    "status": "初出",
    "step": 6,
    "lesson": 14
  },
  {
    "id": 130,
    "kanji": "入",
    "kanjiReading": "い（り）",
    "word": "入口",
    "wordReading": "いりぐち",
    "status": "初出",
    "step": 5,
    "lesson": 15
  },
  {
    "id": 131,
    "kanji": "入",
    "kanjiReading": "はい（る）",
    "word": "入ります",
    "wordReading": "はいります",
    "status": "再出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 132,
    "kanji": "入",
    "kanjiReading": "ニュウ",
    "word": "記入する",
    "wordReading": "きにゅうする",
    "status": "再出",
    "step": 14,
    "lesson": 15
  },
  {
    "id": 133,
    "kanji": "入",
    "kanjiReading": "い（れる）",
    "word": "入れる",
    "wordReading": "いれる",
    "status": "再出",
    "step": 9,
    "lesson": 4
  },
  {
    "id": 134,
    "kanji": "入",
    "kanjiReading": "ニュウ",
    "word": "入院する",
    "wordReading": "にゅういんする",
    "status": "再出",
    "step": 12,
    "lesson": 10
  },
  {
    "id": 135,
    "kanji": "入",
    "kanjiReading": "ニュウ",
    "word": "入力する",
    "wordReading": "にゅうりょくする",
    "status": "再出",
    "step": 13,
    "lesson": 14
  },
  {
    "id": 136,
    "kanji": "口",
    "kanjiReading": "くち／ぐち",
    "word": "入口",
    "wordReading": "いりぐち",
    "status": "初出",
    "step": 5,
    "lesson": 15
  },
  {
    "id": 137,
    "kanji": "口",
    "kanjiReading": "くち／ぐち",
    "word": "出口",
    "wordReading": "でぐち",
    "status": "再出",
    "step": 5,
    "lesson": 15
  },
  {
    "id": 138,
    "kanji": "口",
    "kanjiReading": "くち",
    "word": "口",
    "wordReading": "くち",
    "status": "再出",
    "step": 14,
    "lesson": 16
  },
  {
    "id": 139,
    "kanji": "口",
    "kanjiReading": "くち／ぐち",
    "word": "窓口",
    "wordReading": "まどぐち",
    "status": "再出",
    "step": 13,
    "lesson": 14
  },
  {
    "id": 140,
    "kanji": "出",
    "kanjiReading": "で（る）",
    "word": "出口",
    "wordReading": "でぐち",
    "status": "初出",
    "step": 5,
    "lesson": 15
  },
  {
    "id": 141,
    "kanji": "出",
    "kanjiReading": "で（かける）",
    "word": "出かける",
    "wordReading": "でかける",
    "status": "再出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 142,
    "kanji": "出",
    "kanjiReading": "シュツ／シュッ",
    "word": "出発する",
    "wordReading": "しゅっぱつする",
    "status": "再出",
    "step": 10,
    "lesson": 5
  },
  {
    "id": 143,
    "kanji": "出",
    "kanjiReading": "だ（す）",
    "word": "出す",
    "wordReading": "だす",
    "status": "再出",
    "step": 14,
    "lesson": 15
  },
  {
    "id": 144,
    "kanji": "階",
    "kanjiReading": "カイ",
    "word": "～階",
    "wordReading": "～かい",
    "status": "初出",
    "step": 5,
    "lesson": 15
  },
  {
    "id": 145,
    "kanji": "押",
    "kanjiReading": "お（す）",
    "word": "押す",
    "wordReading": "おす",
    "status": "初出",
    "step": 5,
    "lesson": 15
  },
  {
    "id": 146,
    "kanji": "引",
    "kanjiReading": "ひ（く）",
    "word": "引く",
    "wordReading": "ひく",
    "status": "初出",
    "step": 5,
    "lesson": 15
  },
  {
    "id": 147,
    "kanji": "安",
    "kanjiReading": "やす（い）",
    "word": "安い",
    "wordReading": "やすい",
    "status": "初出",
    "step": 5,
    "lesson": 15
  },
  {
    "id": 148,
    "kanji": "一",
    "kanjiReading": "イチ",
    "word": "一",
    "wordReading": "いち",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 149,
    "kanji": "二",
    "kanjiReading": "ニ",
    "word": "二",
    "wordReading": "に",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 150,
    "kanji": "三",
    "kanjiReading": "サン",
    "word": "三",
    "wordReading": "さん",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 151,
    "kanji": "四",
    "kanjiReading": "よん",
    "word": "四",
    "wordReading": "よん",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 152,
    "kanji": "五",
    "kanjiReading": "ゴ",
    "word": "五",
    "wordReading": "ご",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 153,
    "kanji": "六",
    "kanjiReading": "ロク",
    "word": "六",
    "wordReading": "ろく",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 154,
    "kanji": "七",
    "kanjiReading": "なな",
    "word": "七",
    "wordReading": "なな",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 155,
    "kanji": "八",
    "kanjiReading": "ハチ",
    "word": "八",
    "wordReading": "はち",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 156,
    "kanji": "九",
    "kanjiReading": "キュウ",
    "word": "九",
    "wordReading": "きゅう",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 157,
    "kanji": "十",
    "kanjiReading": "ジュウ",
    "word": "十",
    "wordReading": "じゅう",
    "status": "初出",
    "step": 5,
    "lesson": 16
  },
  {
    "id": 158,
    "kanji": "百",
    "kanjiReading": "ヒャク",
    "word": "百",
    "wordReading": "ひゃく",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 159,
    "kanji": "千",
    "kanjiReading": "セン",
    "word": "千",
    "wordReading": "せん",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 160,
    "kanji": "万",
    "kanjiReading": "マン",
    "word": "万",
    "wordReading": "まん",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 161,
    "kanji": "円",
    "kanjiReading": "エン",
    "word": "～円",
    "wordReading": "～えん",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 162,
    "kanji": "休",
    "kanjiReading": "やす（み）",
    "word": "休み",
    "wordReading": "やすみ",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 163,
    "kanji": "映",
    "kanjiReading": "エイ",
    "word": "映画",
    "wordReading": "えいが",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 164,
    "kanji": "画",
    "kanjiReading": "ガ",
    "word": "映画",
    "wordReading": "えいが",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 165,
    "kanji": "画",
    "kanjiReading": "かく",
    "word": "計画",
    "wordReading": "けいかく",
    "status": "再出",
    "step": 10,
    "lesson": 5
  },
  {
    "id": 166,
    "kanji": "語",
    "kanjiReading": "ゴ",
    "word": "日本語",
    "wordReading": "にほんご",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 167,
    "kanji": "語",
    "kanjiReading": "ゴ",
    "word": "英語",
    "wordReading": "えいご",
    "status": "再出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 168,
    "kanji": "勉",
    "kanjiReading": "ベン",
    "word": "勉強します",
    "wordReading": "べんきょうします",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 169,
    "kanji": "強",
    "kanjiReading": "キョウ",
    "word": "勉強します",
    "wordReading": "べんきょうします",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 170,
    "kanji": "強",
    "kanjiReading": "つよ（い）",
    "word": "強い",
    "wordReading": "つよい",
    "status": "再出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 171,
    "kanji": "買",
    "kanjiReading": "か（う）",
    "word": "買います",
    "wordReading": "かいます",
    "status": "初出",
    "step": 6,
    "lesson": 17
  },
  {
    "id": 172,
    "kanji": "温",
    "kanjiReading": "オン",
    "word": "温泉",
    "wordReading": "おんせん",
    "status": "初出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 173,
    "kanji": "温",
    "kanjiReading": "オン",
    "word": "温度",
    "wordReading": "おんど",
    "status": "再出",
    "step": 14,
    "lesson": 15
  },
  {
    "id": 174,
    "kanji": "泉",
    "kanjiReading": "セン",
    "word": "温泉",
    "wordReading": "おんせん",
    "status": "初出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 175,
    "kanji": "予",
    "kanjiReading": "ヨ",
    "word": "予定",
    "wordReading": "よてい",
    "status": "初出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 176,
    "kanji": "予",
    "kanjiReading": "ヨ",
    "word": "予約",
    "wordReading": "よやく",
    "status": "再出",
    "step": 9,
    "lesson": 3
  },
  {
    "id": 177,
    "kanji": "定",
    "kanjiReading": "テイ",
    "word": "予定",
    "wordReading": "よてい",
    "status": "初出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 178,
    "kanji": "定",
    "kanjiReading": "テイ",
    "word": "指定席",
    "wordReading": "していせき",
    "status": "再出",
    "step": 10,
    "lesson": 6
  },
  {
    "id": 179,
    "kanji": "定",
    "kanjiReading": "テイ",
    "word": "設定する",
    "wordReading": "せっていする",
    "status": "再出",
    "step": 14,
    "lesson": 15
  },
  {
    "id": 180,
    "kanji": "旅",
    "kanjiReading": "リョ",
    "word": "旅行します",
    "wordReading": "りょこうします",
    "status": "初出",
    "step": 6,
    "lesson": 18
  },
  {
    "id": 181,
    "kanji": "旅",
    "kanjiReading": "リョ",
    "word": "旅館",
    "wordReading": "りょかん",
    "status": "再出",
    "step": 10,
    "lesson": 5
  },
  {
    "id": 182,
    "kanji": "学",
    "kanjiReading": "ガク",
    "word": "学生",
    "wordReading": "がくせい",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 183,
    "kanji": "学",
    "kanjiReading": "ガク／ガッ",
    "word": "学校",
    "wordReading": "がっこう",
    "status": "再出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 184,
    "kanji": "学",
    "kanjiReading": "ガク",
    "word": "大学",
    "wordReading": "だいがく",
    "status": "再出",
    "step": 15,
    "lesson": 9
  },
  {
    "id": 185,
    "kanji": "学",
    "kanjiReading": "ガク",
    "word": "留学する",
    "wordReading": "りゅうがくする",
    "status": "再出",
    "step": 15,
    "lesson": 18
  },
  {
    "id": 186,
    "kanji": "生",
    "kanjiReading": "セイ",
    "word": "学生",
    "wordReading": "がくせい",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 187,
    "kanji": "生",
    "kanjiReading": "セイ",
    "word": "生活",
    "wordReading": "せいかつ",
    "status": "再出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 188,
    "kanji": "生",
    "kanjiReading": "セイ",
    "word": "先生",
    "wordReading": "せんせい",
    "status": "再出",
    "step": 15,
    "lesson": 10
  },
  {
    "id": 189,
    "kanji": "生",
    "kanjiReading": "ジョウ",
    "word": "誕生日",
    "wordReading": "たんじょうび",
    "status": "再出",
    "step": 11,
    "lesson": 18
  },
  {
    "id": 190,
    "kanji": "生",
    "kanjiReading": "う（まれる）",
    "word": "生まれる",
    "wordReading": "うまれる",
    "status": "再出",
    "step": 11,
    "lesson": 18
  },
  {
    "id": 191,
    "kanji": "生",
    "kanjiReading": "なま",
    "word": "生",
    "wordReading": "なま",
    "status": "再出",
    "step": 9,
    "lesson": 3
  },
  {
    "id": 192,
    "kanji": "生",
    "kanjiReading": "セイ",
    "word": "生産する",
    "wordReading": "せいさんする",
    "status": "再出",
    "step": 12,
    "lesson": 7
  },
  {
    "id": 193,
    "kanji": "校",
    "kanjiReading": "コウ",
    "word": "学校",
    "wordReading": "がっこう",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 194,
    "kanji": "校",
    "kanjiReading": "コウ",
    "word": "高校",
    "wordReading": "こうこう",
    "status": "再出",
    "step": 15,
    "lesson": 9
  },
  {
    "id": 195,
    "kanji": "活",
    "kanjiReading": "カツ",
    "word": "生活",
    "wordReading": "せいかつ",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 196,
    "kanji": "去",
    "kanjiReading": "キョ",
    "word": "去年",
    "wordReading": "きょねん",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 197,
    "kanji": "先",
    "kanjiReading": "セン",
    "word": "先週",
    "wordReading": "せんしゅう",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 198,
    "kanji": "先",
    "kanjiReading": "セン",
    "word": "先生",
    "wordReading": "せんせい",
    "status": "再出",
    "step": 15,
    "lesson": 10
  },
  {
    "id": 199,
    "kanji": "先",
    "kanjiReading": "さき",
    "word": "連絡先",
    "wordReading": "れんらくさき",
    "status": "再出",
    "step": 11,
    "lesson": 14
  },
  {
    "id": 200,
    "kanji": "仕",
    "kanjiReading": "シ",
    "word": "仕事",
    "wordReading": "しごと",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 201,
    "kanji": "事",
    "kanjiReading": "こと／ごと",
    "word": "仕事",
    "wordReading": "しごと",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 202,
    "kanji": "事",
    "kanjiReading": "ジ",
    "word": "食事",
    "wordReading": "しょくじ",
    "status": "再出",
    "step": 8,
    "lesson": 8
  },
  {
    "id": 203,
    "kanji": "事",
    "kanjiReading": "ジ",
    "word": "用事",
    "wordReading": "ようじ",
    "status": "再出",
    "step": 11,
    "lesson": 14
  },
  {
    "id": 204,
    "kanji": "事",
    "kanjiReading": "ジ",
    "word": "工事",
    "wordReading": "こうじ",
    "status": "再出",
    "step": 12,
    "lesson": 7
  },
  {
    "id": 205,
    "kanji": "元",
    "kanjiReading": "ゲン",
    "word": "元気（な）",
    "wordReading": "げんき（な）",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 206,
    "kanji": "気",
    "kanjiReading": "キ",
    "word": "元気（な）",
    "wordReading": "げんき（な）",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 207,
    "kanji": "気",
    "kanjiReading": "キ",
    "word": "天気",
    "wordReading": "てんき",
    "status": "再出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 208,
    "kanji": "気",
    "kanjiReading": "キ",
    "word": "電気",
    "wordReading": "でんき",
    "status": "再出",
    "step": 11,
    "lesson": 13
  },
  {
    "id": 209,
    "kanji": "気",
    "kanjiReading": "キ",
    "word": "病気",
    "wordReading": "びょうき",
    "status": "再出",
    "step": 14,
    "lesson": 15
  },
  {
    "id": 210,
    "kanji": "忙",
    "kanjiReading": "いそが（しい）",
    "word": "忙しい",
    "wordReading": "いそがしい",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 211,
    "kanji": "働",
    "kanjiReading": "はたら（く）",
    "word": "働く",
    "wordReading": "はたらく",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 212,
    "kanji": "作",
    "kanjiReading": "つく（る）",
    "word": "作る",
    "wordReading": "つくる",
    "status": "初出",
    "step": 7,
    "lesson": 1
  },
  {
    "id": 213,
    "kanji": "人",
    "kanjiReading": "ひと",
    "word": "人",
    "wordReading": "ひと",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 214,
    "kanji": "人",
    "kanjiReading": "ニン",
    "word": "～人",
    "wordReading": "～にん",
    "status": "再出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 215,
    "kanji": "人",
    "kanjiReading": "ジン",
    "word": "～人",
    "wordReading": "～じん",
    "status": "再出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 216,
    "kanji": "人",
    "kanjiReading": "*特別な読み方",
    "word": "大人",
    "wordReading": "おとな",
    "status": "再出",
    "step": 12,
    "lesson": 9
  },
  {
    "id": 217,
    "kanji": "犬",
    "kanjiReading": "いぬ",
    "word": "犬",
    "wordReading": "いぬ",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 218,
    "kanji": "族",
    "kanjiReading": "ゾク",
    "word": "家族",
    "wordReading": "かぞく",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 219,
    "kanji": "夕",
    "kanjiReading": "ゆう",
    "word": "夕方",
    "wordReading": "ゆうがた",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 220,
    "kanji": "方",
    "kanjiReading": "かた／がた",
    "word": "夕方",
    "wordReading": "ゆうがた",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 221,
    "kanji": "方",
    "kanjiReading": "ホウ",
    "word": "調理方法",
    "wordReading": "ちょうりほうほう",
    "status": "再出",
    "step": 9,
    "lesson": 12
  },
  {
    "id": 222,
    "kanji": "方",
    "kanjiReading": "かた",
    "word": "～方",
    "wordReading": "～かた",
    "status": "再出",
    "step": 9,
    "lesson": 4
  },
  {
    "id": 223,
    "kanji": "英",
    "kanjiReading": "エイ",
    "word": "英語",
    "wordReading": "えいご",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 224,
    "kanji": "音",
    "kanjiReading": "オン",
    "word": "音楽",
    "wordReading": "おんがく",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 225,
    "kanji": "音",
    "kanjiReading": "おと",
    "word": "音",
    "wordReading": "おと",
    "status": "再出",
    "step": 11,
    "lesson": 13
  },
  {
    "id": 226,
    "kanji": "楽",
    "kanjiReading": "ガク",
    "word": "音楽",
    "wordReading": "おんがく",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 227,
    "kanji": "楽",
    "kanjiReading": "たの（しい）",
    "word": "楽しい",
    "wordReading": "たのしい",
    "status": "再出",
    "step": 8,
    "lesson": 8
  },
  {
    "id": 228,
    "kanji": "習",
    "kanjiReading": "なら（う）",
    "word": "習う",
    "wordReading": "ならう",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 229,
    "kanji": "習",
    "kanjiReading": "シュウ",
    "word": "練習",
    "wordReading": "れんしゅう",
    "status": "再出",
    "step": 15,
    "lesson": 9
  },
  {
    "id": 230,
    "kanji": "習",
    "kanjiReading": "シュウ",
    "word": "習慣",
    "wordReading": "しゅうかん",
    "status": "再出",
    "step": 12,
    "lesson": 10
  },
  {
    "id": 231,
    "kanji": "話",
    "kanjiReading": "はな（す）",
    "word": "話す",
    "wordReading": "はなす",
    "status": "初出",
    "step": 7,
    "lesson": 2
  },
  {
    "id": 232,
    "kanji": "話",
    "kanjiReading": "ワ",
    "word": "電話番号",
    "wordReading": "でんわばんごう",
    "status": "再出",
    "step": 9,
    "lesson": 3
  },
  {
    "id": 233,
    "kanji": "季",
    "kanjiReading": "キ",
    "word": "季節",
    "wordReading": "きせつ",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 234,
    "kanji": "節",
    "kanjiReading": "セツ",
    "word": "季節",
    "wordReading": "きせつ",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 235,
    "kanji": "春",
    "kanjiReading": "はる",
    "word": "春",
    "wordReading": "はる",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 236,
    "kanji": "夏",
    "kanjiReading": "なつ",
    "word": "夏",
    "wordReading": "なつ",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 237,
    "kanji": "秋",
    "kanjiReading": "あき",
    "word": "秋",
    "wordReading": "あき",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 238,
    "kanji": "冬",
    "kanjiReading": "ふゆ",
    "word": "冬",
    "wordReading": "ふゆ",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 239,
    "kanji": "花",
    "kanjiReading": "はな",
    "word": "花",
    "wordReading": "はな",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 240,
    "kanji": "同",
    "kanjiReading": "おな（じ）",
    "word": "同じ",
    "wordReading": "おなじ",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 241,
    "kanji": "暑",
    "kanjiReading": "あつ（い）",
    "word": "暑い",
    "wordReading": "あつい",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 242,
    "kanji": "寒",
    "kanjiReading": "さむ（い）",
    "word": "寒い",
    "wordReading": "さむい",
    "status": "初出",
    "step": 7,
    "lesson": 3
  },
  {
    "id": 243,
    "kanji": "天",
    "kanjiReading": "テン",
    "word": "天気",
    "wordReading": "てんき",
    "status": "初出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 244,
    "kanji": "晴",
    "kanjiReading": "は（れ）",
    "word": "晴れ",
    "wordReading": "はれ",
    "status": "初出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 245,
    "kanji": "雨",
    "kanjiReading": "あめ",
    "word": "雨",
    "wordReading": "あめ",
    "status": "初出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 246,
    "kanji": "雪",
    "kanjiReading": "ゆき",
    "word": "雪",
    "wordReading": "ゆき",
    "status": "初出",
    "step": 7,
    "lesson": 4
  },
  {
    "id": 247,
    "kanji": "風",
    "kanjiReading": "かぜ",
    "word": "風",
    "wordReading": "かぜ",
    "status": "初出",
    "step": 7,
    "lesson": 4
  }
];
