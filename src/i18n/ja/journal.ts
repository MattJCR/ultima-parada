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
  'board.prompt': '貼り紙を見る',
  'board.empty': '壁には画鋲、漆喰にはもうない紙の跡が残っている。',
  'board.some': '私が読んだものの写しだ。貼ったのは私ではない。空きはあと{count}枚。',
  'board.newOne': 'ベンチの脇の紙が、この前より一枚増えている。',
  'board.newMany': 'ベンチの脇の紙が、この前より{count}枚増えている。',
  'known.more': 'もっと下の分は、まだ手元にない。',
  'known.gaps': '前のほうのページが抜けている。',
  'known.marta.title': 'マルタについて分かったこと',
  'known.marta.0':
    '私より前に、ここで目を覚ました人がいる。マルタだ。最初に見つけた出口へ駆け出すな、と書き残している。夫を捜して歩いて下りた。見つけられたのだろうか。',
  'known.marta.1':
    'マルタの夫アンドレスは大工だ。終電に乗り、ホームから電話をかけ、家には帰らなかった。切符売り場で、夜勤のオルテガを訪ねろと言われた。',
  'known.marta.2':
    'オルテガは閉門後もマルタを残らせた。タイルに赤鉛筆の十字と、彼女の身長が書いてあった。その日に書かれたものだとオルテガは言った。',
  'known.marta.3':
    'マルタはホームの端で「間借り人」を見た。目を離さずに後ずさりして、扉までたどり着いた。あれは眠っている人が好きだと、清掃係が話していた。',
  'known.marta.4':
    '車庫の暗い車両に、人が座って電車を待っている。アンドレスの上着がそこにあった。マルタは少し座っただけで、自分の住む通りの名を忘れかけた。',
  'known.marta.5':
    'マルタはいちばん下でアンドレスを見つけ、階段を上りはじめた。彼女が先だ。振り返るなと彼は言った。手帳は一段目に残されていた。二人とも上に着いたのだろうか。',
  'known.ortega.title': 'オルテガについて分かったこと',
  'known.ortega.1':
    '夜勤のオルテガは、出る客が入る客より少なくても「異常なし」と書く。ベンチで眠っていた男が、門を閉めたまま消えた。',
  'known.ortega.2':
    'ベルモンテ財団は二十二年間、毎月オルテガに封筒を渡している。見たことを話さないためだ。その裏で、彼は名前を書き留めている。',
  'known.ortega.3':
    '間借り人には背を向けない。だが見つめすぎず、返事もしない。古い警備員がオルテガに教えた。禁じられていると知りながら、彼はマルタを残らせた。',
  'known.ortega.4':
    'オルテガは名簿を灯火新聞の記者に持ち込んだ。一回目は載り、二回目は出なかった。下のものを誰が造ったのか説明できないから、地下鉄は閉鎖されない。',
  'known.ortega.5':
    'オルテガは手帳の写しを娘に送り、見捨てた人たちを捜しに下りていった。閉ざされた入口から汽笛が三度聞こえたら、それは彼だ。',
  'known.revisor.title': 'エウセビオについて分かったこと(1919年)',
  'known.revisor.1':
    '1919年、最初のトンネルを掘ると、向こう側に完成した駅があった。明かりはともり、ベンチの下には靴があった。誰が造ったのか。',
  'known.revisor.2':
    'アウグスト・ベルモンテはそれを自分の工事だと発表した。図面に署名しなかった技師は、仕事に来なくなった。',
  'known.revisor.3':
    '職長のエウセビオは、仲間のパコが連れていかれるのを見た。アウグストは驚かなかった。母親にはパコの名で為替が送られた。',
  'known.revisor.4':
    '二番ホームの下には、この町より古い服と硬貨がある。下にいるものは、工事と一緒に来たのではない。',
  'known.revisor.5':
    'エウセビオは、ベルモンテは何も造っていないと書き残した。証拠である技師アルダナの報告書は、ベルモンテ家が探さない場所へ持って下りた。まだそこにあるのだろうか。',
  'journal.omen.title': '見る前に',
  'journal.omen.text':
    '誰もいないはずの場所で音がして、ライトが一瞬揺れた。あれを目の前にする少し前のことだった。なら、打つ手はある。走らず、扉を乱暴に閉めずに歩いて離れるか、ロッカーか個室か担架の下に入ってライトを消すことだ。入るところを見られたら、意味がない。',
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
