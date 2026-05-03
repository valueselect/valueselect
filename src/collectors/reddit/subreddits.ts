/**
 * Subreddit watch list, organized by topical cluster.
 * Cluster name is stored on each signal as cluster_hint and informs the labeler.
 */
export const SUBREDDITS: ReadonlyArray<{ cluster: string; name: string }> = [
  // Theology / Christianity
  { cluster: "theology", name: "Christianity" },
  { cluster: "theology", name: "Catholicism" },
  { cluster: "theology", name: "Reformed" },
  { cluster: "theology", name: "OrthodoxChristianity" },
  { cluster: "theology", name: "TrueChristian" },
  { cluster: "theology", name: "AskAChristian" },
  { cluster: "theology", name: "ChristianMusic" },

  // Comedy / Sketch
  { cluster: "comedy", name: "sketchcomedy" },
  { cluster: "comedy", name: "standupshots" },
  { cluster: "comedy", name: "ImprovComedy" },
  { cluster: "comedy", name: "comedyheaven" },
  { cluster: "comedy", name: "comedy" },
  { cluster: "comedy", name: "youtube" },

  // Music industry
  { cluster: "music_industry", name: "WeAreTheMusicMakers" },
  { cluster: "music_industry", name: "musicindustry" },
  { cluster: "music_industry", name: "Songwriting" },
  { cluster: "music_industry", name: "musicians" },
  { cluster: "music_industry", name: "independentmusic" },

  // D&D / Tabletop
  { cluster: "dnd", name: "dndmemes" },
  { cluster: "dnd", name: "DnD" },
  { cluster: "dnd", name: "rpg" },
  { cluster: "dnd", name: "DungeonsAndDragons" },
  { cluster: "dnd", name: "CriticalRole" },

  // Masculinity / Brotherhood
  { cluster: "masculinity", name: "AskMen" },
  { cluster: "masculinity", name: "MensLib" },
  { cluster: "masculinity", name: "AskMenOver30" },

  // Musicals
  { cluster: "musicals", name: "musicals" },
  { cluster: "musicals", name: "Broadway" },

  // YouTube / Creator
  { cluster: "creator", name: "NewTubers" },
  { cluster: "creator", name: "PartneredYoutube" },
  { cluster: "creator", name: "youtubers" },

  // Culture / Discourse
  { cluster: "culture", name: "TrueFilm" },
  { cluster: "culture", name: "popculturechat" },
];
