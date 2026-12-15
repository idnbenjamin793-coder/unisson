# Modèles de traduction de Multichat (hébreu)

Ces fichiers servent à notre moteur de traduction sur l'appareil (js/mt.js) : l'hébreu, dans les deux sens. Personne ne
proposait ces modèles dans un format que le navigateur sait lire ; nous les avons convertis nous-mêmes.

| Dossier | Sens | Modèle d'origine (Hugging Face) | Version d'origine |
|---|---|---|---|
| opus-mt-fr-he | français → hébreu | Helsinki-NLP/opus-mt-fr-he | 995dc56c0cac32739c2167f7b866680bff582076 |
| opus-mt-en-he | anglais → hébreu | Helsinki-NLP/opus-mt-en-he | b3df900afbb13bc343b0d28a03ac6f7990091f54 |
| opus-mt-es-he | espagnol → hébreu | Helsinki-NLP/opus-mt-es-he | 1d51afe75e6f19d15a9c002c20450881252f81d8 |
| opus-mt-he-es | hébreu → espagnol | Helsinki-NLP/opus-mt-he-es | b5a2d716b37dead1ae5bfbf682ece4a5fe6e7162 |

**Auteurs et licence.** Modèles OPUS-MT, Language Technology Research Group de l'université d'Helsinki (Jörg Tiedemann et
coll.), publiés sous licence Apache 2.0 (texte complet : LICENSE-2.0.txt, dans ce dossier). Référence : Tiedemann & Thottingal,
« OPUS-MT — Building open translation services for the World », EAMT 2020.

**Ce que nous avons changé** (au sens de la licence, section 4) : uniquement le format. Export ONNX (optimum 1.16.2, torch
2.2.2, transformers 4.36.2), décodeur fusionné (avec et sans mémoire des mots déjà produits), poids allégés en 8 bits
(onnxruntime 1.17.1, quantification dynamique, comme les modèles « Xenova » de transformers.js), fichier tokenizer.json
écrit pour transformers.js. Les poids eux-mêmes ne sont pas réentraînés. La couche de sortie garde sa propre copie allégée
(au lieu d'être recalculée depuis le vocabulaire à chaque mot) : 3 fois plus rapide, pour 30 Mo de plus.
