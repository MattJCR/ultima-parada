/** 「journal」セクションの文言。 */
export const journal = {
  // ゲーム自身が書く日記のメモ(参照として記録される:`<キー>.title` と `.text`)
  'journal.keyClosed.title': '閉ざされたもの',
  'journal.keyClosed.text': '{station}(地下{level}階)に{key}がある。{reason}。',
  'journal.door.card.title': '関係者用の扉',
  'journal.door.card.text': '{station}に、青いカードで開く保守用の扉がある。遠回りをせずに済む。',
  'journal.door.bolt.title': '関係者用の扉',
  'journal.door.bolt.text':
    '{station}に、向こう側から閂のかかった扉がある。あちらから開ければ、もう閂はかからない。',
  'journal.door.blue.title': '青い扉',
  'journal.door.blue.text':
    '{station}(地下{level}階)、指令室の扉にはリーダーがある。青いカードを求めている。',
  'journal.descend.title': '閉ざされた通路',
  'journal.descend.text': '{station}に、地下{level}階への通路がある。{reason}。',
  'journal.master.title': 'マスターレバー',
  'journal.master.text':
    '地下{level}階区画のレバーを下ろした。{station}から{stationTarget}へ、直通列車が出る。',
  'journal.control.code.title': '地下{level}階区画の制御室',
  'journal.control.code.text':
    '場所は{station}。盤は四桁の数字を求めている。この階のどこかに、誰かが書き留めているはずだ。',
  'journal.control.stations.title': '地下{level}階区画の制御室',
  'journal.control.stations.text':
    '場所は{station}。盤は、ある路線の駅を順番どおりに求めている。順番は乗って覚えるもの。日記の地図が、少しずつ描いてくれる。',
  'journal.control.energy.title': '地下{level}階区画の制御室',
  'journal.control.energy.text':
    '場所は{station}。回路は五つ、ヒューズは三つだけ。回路ごとに点く灯りが違う。四つの灯りを、すべて点けたままにすること。',
  'journal.control.slot.title': '地下{level}階区画の制御室',
  'journal.control.slot.text':
    '場所は{station}。軸にクランクが足りない。この階の、別の駅にあるはずだ。',
  'journal.control.observe.title': '地下{level}階区画の制御室',
  'journal.control.observe.text':
    '場所は{station}。録音が四つと、公式の告示がひとつ。ひとつだけ内容が違う。それが、本物のホームの録音だ。',
  'journal.code.title': '書き留めた番号',
  'journal.code.text': '{stationWhere}(地下{level}階)の制御室:{code}',
  'journal.cab.title': '保守列車',
  'journal.cab.text':
    '{station}に、運転台の閉ざされた入換機関車がある。リーダーは赤いカードのものだ。',
  'journal.ticketHint.title': '切符',
  'journal.ticketHint.text': '改札の非常開放には、切符がいる。線路の両側の券売機で買える。',
  'journal.power.title': '電気がない',
  'journal.power.text':
    'モーターの止まった駅がある。改札も、機械も、盤も動かない。床の緑の誘導灯が機械室へ導く。レバーはそこにある。',
  'journal.ticket.title': 'あなたの切符',
  'journal.ticket.text':
    '普通乗車券、今夜のみ有効。その下に、大文字で名前がある:「{name}」。あなたのものだ。',
  'journal.shortcut.card.title': '青いカード',
  'journal.shortcut.card.text':
    '保守用のカード。信号室のほかに、どの駅でも「関係者専用」と書かれた扉を開ける。遠回りを省く近道になる。',
  'journal.shortcut.level.title': '地下{level}階への近道',
  'journal.shortcut.level.text':
    '線路で何かが変わった。{station}の{line}号線のホームから、地下{level}階へ直通で降りる電車が出るようになった。\n側面の赤い表示が目印だ:直通 -{level}。',
} as const;
