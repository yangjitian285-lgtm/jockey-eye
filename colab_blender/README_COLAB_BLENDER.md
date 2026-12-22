# JOCKEY EYE — Colab × Blender 4.2 + Neon 魔改造ガイド

Google Colab の GPU 上で **Blender 4.2 LTS + Cycles** を実行し、超高精細 PBR 3Dアセット＆2Kベイクマップを生成してゲームへ組み込む手順です。

---

## ステップ 1：Google Colab でアセット工場を実行（約 2〜4 分）

1. [Google Colab](https://colab.research.google.com/) を開き、本フォルダの **`JOCKEY_EYE_Blender_Factory.ipynb`** をアップロードして開く
2. 上部メニュー **「ランタイム」→「ランタイムのタイプを変更」→「T4 GPU」** を選択して保存
3. セルを上から順番に実行：
   - **Step 1**: Blender 4.2 LTS を自動インストール（約 30 秒）
   - **Step 2**: 本フォルダの **`upload_to_colab.zip`**（1ファイルだけ！）をアップロード
   - **Step 3**: `QUALITY = 'ULTRA'` で Blender Cycles アセット工場を実行
   - **Step 4**: 生成されたスタジアム・馬体 PBR・3D芝生・夕景スカイボックスをプレビュー確認
   - **Step 5**: **`jockey_eye_assets.zip`** を自動ダウンロード

---

## ステップ 2：ゲームフォルダに展開して起動

1. ダウンロードした **`jockey_eye_assets.zip`** を解凍し、中の **`assets/`** フォルダを **`競馬ゲーム/`** 直下に上書き配置する
   ```text
   競馬ゲーム/
   ├─ assets/
   │   ├─ manifest.json
   │   ├─ horse_pbr/   (horse_normal.png, horse_ao.png, horse_roughness.png, horse_cavity.png)
   │   ├─ models/      (grandstand.glb, starting_gate.glb, goal_tower.glb, jumbotron.glb, racing_tack.glb, paddock_ring.glb, stadium_trees.glb, light_tower.glb)
   │   ├─ textures/    (turf_*, dirt_* Cycles PBRマップ)
   │   └─ hdri/        (sky_day.png, sky_evening.png, sky_night.png)
   ├─ start_game.bat   ← ★これをダブルクリック！
   └─ index.html
   ```
2. **`start_game.bat`** をダブルクリックするとローカルサーバー（`http://127.0.0.1:8765`）が起動し、ブラウザが開きます
3. タイトル画面左下に緑色の **`BLENDER 4.x CYCLES PBR: XX アセット適用中`** バッジが点灯していれば完全反映済みです！

> ※ Colab 実行前でも **`start_game.bat`** を起動すれば、Neon 魔改造エンジン（PBR芝・水たまり・3,200人の3D観客・カメラフラッシュ・発汗＆泥ハネ・ゴーグル雨滴/泥ワイプ・ボリューメトリック・ゴッドレイ・ボケ味 DoF・3D手綱・強化馬具）が今すぐ遊べます。
