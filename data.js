/* Categorias do jogo "Adivinha na Testa".
 * Cada item: [nome, emoji]. O emoji é opcional (string vazia usa o emoji da categoria).
 */
window.HEADSUP_DATA = [
  {
    id: "desenhos",
    name: "Desenhos e Anime",
    emoji: "📺",
    colors: ["#ff6b9d", "#ff9a5a"],
    items: [
      ["Bob Esponja", "🧽"], ["Patrick Estrela", "⭐"], ["Lula Molusco", "🦑"], ["Goku", "🐉"],
      ["Naruto", "🍥"], ["Luffy", "🏴‍☠️"], ["Ash Ketchum", "🧢"], ["Scooby-Doo", "🐶"],
      ["Tom e Jerry", "🐭"], ["Pica-Pau", "🪶"], ["Pernalonga", "🐰"], ["Patolino", "🦆"],
      ["Mônica", "🐰"], ["Cebolinha", "🧅"], ["Cascão", "☔"], ["Magali", "🍉"],
      ["Peppa Pig", "🐷"], ["Ben 10", "⌚"], ["Gumball", "🐱"], ["Hora de Aventura", "🗡️"],
      ["Phineas e Ferb", "📐"], ["Ladybug", "🐞"], ["Tartarugas Ninja", "🐢"], ["Bluey", "🐕"],
      ["Masha e o Urso", "🐻"], ["Smurfs", "💙"], ["Garfield", "🍝"], ["Snoopy", "🐶"],
      ["Show da Luna", "🌙"], ["Galinha Pintadinha", "🐔"], ["Popeye", "💪"], ["Os Flintstones", "🦴"],
      ["Piu-Piu e Frajola", "🐤"], ["Papa-Léguas", "💨"], ["Doraemon", "🤖"], ["Beyblade", "🌀"],
      ["Os Padrinhos Mágicos", "🪄"], ["Vegeta", "👑"]
    ]
  },
  {
    id: "herois",
    name: "Super-heróis",
    emoji: "🦸",
    colors: ["#e53935", "#3949ab"],
    items: [
      ["Homem-Aranha", "🕷️"], ["Batman", "🦇"], ["Superman", "🦸‍♂️"], ["Mulher-Maravilha", "🦸‍♀️"],
      ["Homem de Ferro", "🤖"], ["Capitão América", "🛡️"], ["Thor", "🔨"], ["Hulk", "💚"],
      ["Viúva Negra", "🕸️"], ["Pantera Negra", "🐾"], ["Flash", "⚡"], ["Aquaman", "🔱"],
      ["Lanterna Verde", "💍"], ["Coringa", "🃏"], ["Thanos", "🧤"], ["Wolverine", "🐺"],
      ["Doutor Estranho", "🔮"], ["Homem-Formiga", "🐜"], ["Groot", "🌳"], ["Rocket Raccoon", "🦝"],
      ["Capitã Marvel", "⭐"], ["Feiticeira Escarlate", "✨"], ["Gavião Arqueiro", "🏹"], ["Mulher-Gato", "🐱"],
      ["Robin", "🐦"], ["Ciborgue", "🦾"], ["Venom", "🖤"], ["Shazam", "⚡"],
      ["Miles Morales", "🕷️"], ["Supergirl", "🦸‍♀️"], ["Loki", "🐍"], ["Senhor das Estrelas", "🎧"],
      ["Visão", "💎"], ["Falcão", "🦅"]
    ]
  },
  {
    id: "animais",
    name: "Animais",
    emoji: "🐾",
    colors: ["#43a047", "#9ccc65"],
    items: [
      ["Cachorro", "🐶"], ["Gato", "🐱"], ["Leão", "🦁"], ["Tigre", "🐯"], ["Elefante", "🐘"],
      ["Girafa", "🦒"], ["Macaco", "🐒"], ["Zebra", "🦓"], ["Jacaré", "🐊"], ["Tubarão", "🦈"],
      ["Baleia", "🐳"], ["Golfinho", "🐬"], ["Polvo", "🐙"], ["Pinguim", "🐧"], ["Coruja", "🦉"],
      ["Papagaio", "🦜"], ["Tucano", "🐦"], ["Cobra", "🐍"], ["Tartaruga", "🐢"], ["Sapo", "🐸"],
      ["Coelho", "🐰"], ["Cavalo", "🐴"], ["Vaca", "🐮"], ["Porco", "🐷"], ["Galinha", "🐔"],
      ["Urso", "🐻"], ["Panda", "🐼"], ["Canguru", "🦘"], ["Camelo", "🐫"], ["Borboleta", "🦋"],
      ["Abelha", "🐝"], ["Formiga", "🐜"], ["Aranha", "🕷️"], ["Morcego", "🦇"], ["Rinoceronte", "🦏"],
      ["Hipopótamo", "🦛"], ["Bicho-preguiça", "🦥"], ["Capivara", "🦫"], ["Onça-pintada", "🐆"], ["Flamingo", "🦩"],
      ["Dinossauro", "🦖"], ["Caranguejo", "🦀"]
    ]
  },
  {
    id: "futebol",
    name: "Futebol",
    emoji: "⚽",
    colors: ["#00a651", "#ffd600"],
    items: [
      ["Neymar", "⚽"], ["Pelé", "👑"], ["Messi", "🐐"], ["Cristiano Ronaldo", "⚽"], ["Vini Jr.", "⚽"],
      ["Mbappé", "⚡"], ["Ronaldinho Gaúcho", "😁"], ["Ronaldo Fenômeno", "⚽"], ["Kaká", "⚽"], ["Romário", "⚽"],
      ["Haaland", "🤖"], ["Rodrygo", "⚽"], ["Endrick", "⚽"], ["Marta", "👑"], ["Zico", "⚽"],
      ["Garrincha", "⚽"], ["Casemiro", "⚽"], ["Alisson", "🧤"], ["Raphinha", "⚽"], ["Lamine Yamal", "⚽"],
      ["Flamengo", "🔴"], ["Corinthians", "⚫"], ["Palmeiras", "🟢"], ["São Paulo", "🔴"], ["Santos", "⚪"],
      ["Vasco", "⚫"], ["Grêmio", "🔵"], ["Internacional", "🔴"], ["Cruzeiro", "🦊"], ["Atlético Mineiro", "🐓"],
      ["Fluminense", "🟢"], ["Botafogo", "⭐"], ["Real Madrid", "👑"], ["Barcelona", "🔵"], ["Seleção Brasileira", "🇧🇷"],
      ["Copa do Mundo", "🏆"], ["Goleiro", "🧤"], ["Pênalti", "🥅"], ["Cartão vermelho", "🟥"]
    ]
  },
  {
    id: "filmes",
    name: "Filmes, Disney e Pixar",
    emoji: "🎬",
    colors: ["#8e24aa", "#29b6f6"],
    items: [
      ["Mickey Mouse", "🐭"], ["Minnie", "🎀"], ["Pato Donald", "🦆"], ["Pateta", "🐶"], ["Simba", "🦁"],
      ["Timão e Pumba", "🐗"], ["Nemo", "🐠"], ["Dory", "🐟"], ["Buzz Lightyear", "🚀"], ["Woody", "🤠"],
      ["Elsa", "❄️"], ["Olaf", "⛄"], ["Moana", "🌊"], ["Maui", "🪝"], ["Stitch", "👽"],
      ["Shrek", "🟢"], ["Burro do Shrek", "🫏"], ["Gato de Botas", "🐱"], ["Relâmpago McQueen", "🏎️"], ["Mate (Carros)", "🚚"],
      ["Wall-E", "🤖"], ["Alegria (Divertida Mente)", "😄"], ["Raiva (Divertida Mente)", "😡"], ["Tristeza (Divertida Mente)", "😢"], ["Ansiedade (Divertida Mente)", "😬"],
      ["Os Incríveis", "💥"], ["Sulley", "👹"], ["Mike Wazowski", "👁️"], ["Rapunzel", "👸"], ["Cinderela", "👠"],
      ["Aladdin", "🧞"], ["Gênio da Lâmpada", "🧞‍♂️"], ["Mirabel (Encanto)", "🦋"], ["Remy (Ratatouille)", "🐀"], ["Miguel (Viva)", "🎸"],
      ["Minions", "🍌"], ["Gru", "🦹"], ["Po (Kung Fu Panda)", "🐼"], ["Harry Potter", "⚡"], ["Rei Julien", "👑"],
      ["Carl (Up)", "🎈"], ["Luca", "🐟"]
    ]
  },
  {
    id: "games",
    name: "Games",
    emoji: "🎮",
    colors: ["#5e35b1", "#00e5ff"],
    items: [
      ["Mario", "🍄"], ["Luigi", "💚"], ["Princesa Peach", "👑"], ["Bowser", "🐢"], ["Yoshi", "🦖"],
      ["Donkey Kong", "🦍"], ["Sonic", "💨"], ["Tails", "🦊"], ["Knuckles", "👊"], ["Pikachu", "⚡"],
      ["Charizard", "🔥"], ["Pokébola", "🔴"], ["Steve (Minecraft)", "⛏️"], ["Creeper", "💥"], ["Enderman", "🟪"],
      ["Zumbi do Minecraft", "🧟"], ["Roblox", "🟥"], ["Fortnite", "🪂"], ["Among Us", "🚀"], ["Pac-Man", "🟡"],
      ["Kirby", "🩷"], ["Link (Zelda)", "🗡️"], ["Free Fire", "🔥"], ["Angry Birds", "🐦"], ["Subway Surfers", "🛹"],
      ["Tetris", "🧱"], ["Crash Bandicoot", "🦊"], ["Fall Guys", "🫘"], ["Stumble Guys", "🏃"], ["Brawl Stars", "⭐"],
      ["Clash Royale", "👑"], ["Rocket League", "🚗"], ["Geometry Dash", "🔷"], ["Plants vs. Zombies", "🌻"], ["Eevee", "🦊"],
      ["Mega Man", "🤖"], ["Lego", "🧱"]
    ]
  },
  {
    id: "profissoes",
    name: "Profissões",
    emoji: "👷",
    colors: ["#fb8c00", "#fdd835"],
    items: [
      ["Médico", "🩺"], ["Bombeiro", "🚒"], ["Policial", "👮"], ["Professor", "👨‍🏫"], ["Astronauta", "👨‍🚀"],
      ["Cozinheiro", "👨‍🍳"], ["Dentista", "🦷"], ["Veterinário", "🐕"], ["Piloto de avião", "✈️"], ["Motorista de ônibus", "🚌"],
      ["Jogador de futebol", "⚽"], ["Cantor", "🎤"], ["Pintor", "🎨"], ["Mágico", "🎩"], ["Palhaço", "🤡"],
      ["Fazendeiro", "🚜"], ["Carteiro", "📬"], ["Mecânico", "🔧"], ["Pedreiro", "🧱"], ["Cientista", "🔬"],
      ["Enfermeiro", "💉"], ["Árbitro", "🟨"], ["Fotógrafo", "📷"], ["Detetive", "🕵️"], ["Salva-vidas", "🛟"],
      ["Padeiro", "🥖"], ["Cabeleireiro", "💇"], ["Youtuber", "📹"], ["Programador", "💻"], ["Marinheiro", "⚓"],
      ["Jardineiro", "🌷"], ["Eletricista", "💡"], ["Bailarina", "🩰"], ["Garçom", "🍽️"], ["Arqueólogo", "🦴"],
      ["Pescador", "🎣"], ["Juiz", "⚖️"]
    ]
  },
  {
    id: "objetos",
    name: "Objetos",
    emoji: "🧸",
    colors: ["#00897b", "#4fc3f7"],
    items: [
      ["Guarda-chuva", "☂️"], ["Escova de dentes", "🪥"], ["Óculos", "👓"], ["Relógio", "⌚"], ["Celular", "📱"],
      ["Bola", "⚽"], ["Tesoura", "✂️"], ["Lápis", "✏️"], ["Borracha", "🧽"], ["Mochila", "🎒"],
      ["Travesseiro", "🛏️"], ["Geladeira", "🧊"], ["Televisão", "📺"], ["Controle remoto", "🎛️"], ["Chave", "🔑"],
      ["Vassoura", "🧹"], ["Bicicleta", "🚲"], ["Skate", "🛹"], ["Patins", "⛸️"], ["Violão", "🎸"],
      ["Martelo", "🔨"], ["Lanterna", "🔦"], ["Vela", "🕯️"], ["Espelho", "🪞"], ["Garrafa", "🧴"],
      ["Colher", "🥄"], ["Panela", "🍳"], ["Ventilador", "🌀"], ["Microfone", "🎤"], ["Fone de ouvido", "🎧"],
      ["Câmera", "📷"], ["Cadeado", "🔒"], ["Pipa", "🪁"], ["Ioiô", "🪀"], ["Balão", "🎈"],
      ["Coroa", "👑"], ["Ímã", "🧲"], ["Lupa", "🔍"], ["Videogame", "🎮"], ["Escada", "🪜"]
    ]
  },
  {
    id: "comidas",
    name: "Comidas",
    emoji: "🍕",
    colors: ["#ef6c00", "#ffca28"],
    items: [
      ["Pizza", "🍕"], ["Hambúrguer", "🍔"], ["Batata frita", "🍟"], ["Cachorro-quente", "🌭"], ["Pipoca", "🍿"],
      ["Sorvete", "🍦"], ["Brigadeiro", "🍫"], ["Bolo", "🎂"], ["Coxinha", "🍗"], ["Pastel", "🥟"],
      ["Pão de queijo", "🧀"], ["Açaí", "🫐"], ["Feijoada", "🍲"], ["Churrasco", "🥩"], ["Sushi", "🍣"],
      ["Lasanha", "🍝"], ["Strogonoff", "🍛"], ["Miojo", "🍜"], ["Tapioca", "🫓"], ["Pamonha", "🌽"],
      ["Curau", "🍮"], ["Canjica", "🥣"], ["Quentão", "☕"], ["Paçoca", "🥜"], ["Beiju", "🫓"],
      ["Acarajé", "🧆"], ["Moqueca", "🦐"], ["Pão na chapa", "🍞"], ["Café", "☕"], ["Suco", "🧃"],
      ["Melancia", "🍉"], ["Banana", "🍌"], ["Morango", "🍓"], ["Abacaxi", "🍍"], ["Uva", "🍇"]
    ]
  },
  {
    id: "festas",
    name: "Festas",
    emoji: "🎉",
    colors: ["#d81b60", "#ff8a65"],
    items: [
      ["Aniversário", "🎂"], ["Carnaval", "🎭"], ["Festa junina", "🎪"], ["Natal", "🎄"], ["Réveillon", "🎆"],
      ["Páscoa", "🐰"], ["Halloween", "🎃"], ["Casamento", "💍"], ["Formatura", "🎓"], ["Chá de bebê", "🍼"],
      ["Piquenique", "🧺"], ["Karaokê", "🎤"], ["Show", "🎸"], ["Balada", "🪩"], ["Amigo secreto", "🎁"],
      ["Confete", "🎊"], ["Balão", "🎈"], ["Fantasia", "🦸"], ["Presente", "🎁"], ["Parabéns", "🎶"],
      ["Vela", "🕯️"], ["Convite", "💌"], ["DJ", "🎧"], ["Pista de dança", "💃"], ["Foto", "📸"]
    ]
  },
  {
    id: "brasil",
    name: "Brasil",
    emoji: "🇧🇷",
    colors: ["#2e7d32", "#f9a825"],
    items: [
      ["Cristo Redentor", "🗽"], ["Pão de Açúcar", "⛰️"], ["Amazônia", "🌳"], ["Cataratas", "💦"], ["Pelourinho", "🏘️"],
      ["Capivara", "🦫"], ["Tucano", "🐦"], ["Boto", "🐬"], ["Saci", "🌪️"], ["Curupira", "🦶"],
      ["Iara", "🧜"], ["Chinelo", "🩴"], ["Rede", "🛏️"], ["Guaraná", "🥤"], ["Romeu e Julieta", "🧀"],
      ["Farofa", "🥣"], ["Frevo", "🎺"], ["Forró", "🪗"], ["Bossa nova", "🎶"], ["Axé", "🎤"],
      ["Novela", "📺"], ["Futebol", "⚽"], ["Carnaval", "🎭"], ["Festa junina", "🎪"], ["Churrasco", "🥩"],
      ["Pão de queijo", "🧀"], ["Brigadeiro", "🍫"], ["Açaí", "🫐"], ["Coxinha", "🍗"], ["Pastel", "🥟"]
    ]
  },
  {
    id: "lugares",
    name: "Lugares",
    emoji: "📍",
    colors: ["#0277bd", "#26c6da"],
    items: [
      ["Praia", "🏖️"], ["Hospital", "🏥"], ["Escola", "🏫"], ["Cinema", "🎬"], ["Shopping", "🛍️"],
      ["Aeroporto", "✈️"], ["Padaria", "🥖"], ["Academia", "🏋️"], ["Biblioteca", "📚"], ["Museu", "🖼️"],
      ["Zoológico", "🦁"], ["Parque", "🌳"], ["Estádio", "🏟️"], ["Teatro", "🎭"], ["Igreja", "⛪"],
      ["Farmácia", "💊"], ["Supermercado", "🛒"], ["Banco", "🏦"], ["Correios", "📮"], ["Delegacia", "🚓"],
      ["Restaurante", "🍽️"], ["Hotel", "🏨"], ["Fazenda", "🚜"], ["Floresta", "🌲"], ["Deserto", "🏜️"],
      ["Montanha", "⛰️"], ["Ilha", "🏝️"], ["Cachoeira", "💦"], ["Castelo", "🏰"], ["Estação", "🚉"]
    ]
  }
];
