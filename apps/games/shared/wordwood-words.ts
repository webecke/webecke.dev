/**
 * Wordwood's word lists: a theme for each level (its name is the level's name), each with
 * easy, middle and hard words. Easy words are short and everyday; middle ones are longer;
 * hard ones are longer still, or less common. Capitals A to Z only, at most 10 letters
 * (the smallest grid that takes a hard word is 10 wide). No React.
 */

export interface Theme {
  name: string;
  easy: string[];
  mid: string[];
  hard: string[];
}

export const THEMES: Theme[] = [
  {
    name: 'Pond',
    easy: ['FROG', 'DUCK', 'REED', 'LILY', 'MUD', 'FISH', 'SWAN', 'NEWT', 'MOSS', 'SNAIL'],
    mid: ['TADPOLE', 'HERON', 'RIPPLE', 'CATTAIL', 'BEETLE', 'MINNOW', 'TURTLE', 'OTTER', 'PEBBLE'],
    hard: ['DRAGONFLY', 'KINGFISHER', 'SALAMANDER', 'BULRUSH', 'MUSKRAT', 'WATERBUG', 'DUCKWEED', 'MAYFLY'],
  },
  {
    name: 'Orchard',
    easy: ['APPLE', 'PEAR', 'PLUM', 'FIG', 'LEAF', 'SEED', 'TREE', 'PIT', 'LIME', 'BUD'],
    mid: ['CHERRY', 'APRICOT', 'BLOSSOM', 'LADDER', 'BASKET', 'CIDER', 'ORANGE', 'PEACH', 'LEMON'],
    hard: ['NECTARINE', 'PERSIMMON', 'QUINCE', 'HARVEST', 'PRUNING', 'GRAFTING', 'BEEHIVE', 'TANGERINE'],
  },
  {
    name: 'Ocean',
    easy: ['WAVE', 'SALT', 'CRAB', 'SEAL', 'TIDE', 'REEF', 'KELP', 'SHELL', 'FOAM', 'CLAM'],
    mid: ['DOLPHIN', 'OCTOPUS', 'CORAL', 'WHALE', 'OYSTER', 'LOBSTER', 'SHARK', 'SQUID', 'CURRENT'],
    hard: ['SEAHORSE', 'BARNACLE', 'STARFISH', 'JELLYFISH', 'NARWHAL', 'PLANKTON', 'ANEMONE', 'STINGRAY'],
  },
  {
    name: 'Space',
    easy: ['SUN', 'MOON', 'STAR', 'MARS', 'COMET', 'ORBIT', 'DUST', 'RING', 'SKY', 'VENUS'],
    mid: ['PLANET', 'GALAXY', 'ROCKET', 'SATURN', 'NEBULA', 'METEOR', 'CRATER', 'LAUNCH', 'URANUS'],
    hard: ['ASTEROID', 'TELESCOPE', 'ASTRONAUT', 'JUPITER', 'ECLIPSE', 'SUPERNOVA', 'GRAVITY', 'SATELLITE'],
  },
  {
    name: 'Kitchen',
    easy: ['POT', 'PAN', 'CUP', 'BOWL', 'OVEN', 'FORK', 'SPOON', 'SINK', 'MUG', 'DISH'],
    mid: ['KETTLE', 'SKILLET', 'LADLE', 'WHISK', 'TOASTER', 'BLENDER', 'APRON', 'GRATER', 'PLATTER'],
    hard: ['COLANDER', 'SPATULA', 'CASSEROLE', 'GRIDDLE', 'TEASPOON', 'SAUCEPAN', 'CUPBOARD', 'MICROWAVE'],
  },
  {
    name: 'Weather',
    easy: ['RAIN', 'SNOW', 'HAIL', 'WIND', 'FOG', 'MIST', 'SUNNY', 'GUST', 'DEW', 'HEAT'],
    mid: ['THUNDER', 'CLOUDY', 'BREEZE', 'STORM', 'DRIZZLE', 'SLEET', 'HUMID', 'SHOWER', 'FROST'],
    hard: ['LIGHTNING', 'TORNADO', 'HURRICANE', 'BAROMETER', 'MONSOON', 'BLIZZARD', 'RAINBOW', 'CYCLONE'],
  },
  {
    name: 'Music',
    easy: ['DRUM', 'HARP', 'SONG', 'NOTE', 'TUNE', 'BAND', 'HORN', 'BEAT', 'FLUTE', 'BELL'],
    mid: ['GUITAR', 'PIANO', 'VIOLIN', 'MELODY', 'TRUMPET', 'CHORUS', 'RHYTHM', 'CELLO', 'TEMPO'],
    hard: ['CLARINET', 'SYMPHONY', 'HARMONICA', 'XYLOPHONE', 'ORCHESTRA', 'TAMBOURINE', 'TROMBONE', 'ACCORDION'],
  },
  {
    name: 'Forest',
    easy: ['OAK', 'PINE', 'FERN', 'ELK', 'OWL', 'BARK', 'LOG', 'DEER', 'MOSS', 'TWIG'],
    mid: ['ACORN', 'SQUIRREL', 'MAPLE', 'BADGER', 'CANOPY', 'BIRCH', 'CEDAR', 'RACCOON', 'BRANCH'],
    hard: ['WOODPECKER', 'HEDGEHOG', 'MUSHROOM', 'CHIPMUNK', 'EVERGREEN', 'SEQUOIA', 'PINECONE', 'WILDFLOWER'],
  },
  {
    name: 'Farm',
    easy: ['COW', 'PIG', 'HEN', 'BARN', 'HAY', 'GOAT', 'LAMB', 'MILK', 'EGG', 'CORN'],
    mid: ['TRACTOR', 'FARMER', 'STABLE', 'ROOSTER', 'PASTURE', 'FENCE', 'DONKEY', 'TURKEY', 'SHEEP'],
    hard: ['SCARECROW', 'HAYSTACK', 'CORNFIELD', 'PITCHFORK', 'FARMHOUSE', 'HORSESHOE', 'GRANARY', 'PLOWSHARE'],
  },
  {
    name: 'Garden',
    easy: ['ROSE', 'TULIP', 'SOIL', 'HOSE', 'BEE', 'SEED', 'WEED', 'RAKE', 'POND', 'LILAC'],
    mid: ['DAISY', 'SHOVEL', 'PETAL', 'SPROUT', 'VIOLET', 'CLOVER', 'ORCHID', 'GNOME', 'BRAMBLE'],
    hard: ['SUNFLOWER', 'LAVENDER', 'MARIGOLD', 'HYDRANGEA', 'DAFFODIL', 'TRELLIS', 'GREENHOUSE', 'BEGONIA'],
  },
  {
    name: 'Bakery',
    easy: ['BUN', 'PIE', 'CAKE', 'ROLL', 'BREAD', 'ICING', 'TART', 'OVEN', 'DOUGH', 'FLOUR'],
    mid: ['MUFFIN', 'COOKIE', 'SCONE', 'BAGEL', 'PASTRY', 'CUPCAKE', 'PRETZEL', 'WAFFLE', 'BROWNIE'],
    hard: ['CROISSANT', 'CINNAMON', 'BAGUETTE', 'SHORTBREAD', 'ECLAIR', 'STRUDEL', 'SOURDOUGH', 'MACAROON'],
  },
  {
    name: 'Castle',
    easy: ['KING', 'MOAT', 'TOWER', 'GATE', 'WALL', 'FLAG', 'QUEEN', 'HALL', 'KEEP', 'LORD'],
    mid: ['KNIGHT', 'DRAGON', 'SHIELD', 'THRONE', 'CROWN', 'TURRET', 'BANNER', 'ARMOR', 'JESTER'],
    hard: ['DRAWBRIDGE', 'DUNGEON', 'BANQUET', 'RAMPART', 'PORTCULLIS', 'BATTLEMENT', 'COURTYARD', 'TAPESTRY'],
  },
  {
    name: 'Camping',
    easy: ['TENT', 'FIRE', 'MAP', 'HIKE', 'LAKE', 'CAMP', 'LOG', 'STAR', 'TRAIL', 'COT'],
    mid: ['LANTERN', 'COMPASS', 'CANOE', 'HAMMOCK', 'KINDLING', 'CABIN', 'PADDLE', 'THERMOS', 'RANGER'],
    hard: ['CAMPFIRE', 'FLASHLIGHT', 'BINOCULARS', 'WILDERNESS', 'BACKPACK', 'TRAILHEAD', 'CAMPGROUND', 'KAYAKING'],
  },
  {
    name: 'Sports',
    easy: ['BALL', 'GOAL', 'BAT', 'NET', 'RUN', 'TEAM', 'GOLF', 'KICK', 'SWIM', 'RACE'],
    mid: ['SOCCER', 'TENNIS', 'HOCKEY', 'RACKET', 'SKATE', 'DIVING', 'ROWING', 'CHEER', 'TROPHY'],
    hard: ['BASKETBALL', 'VOLLEYBALL', 'MARATHON', 'GYMNAST', 'REFEREE', 'BADMINTON', 'LACROSSE', 'CHAMPION'],
  },
  {
    name: 'Colors',
    easy: ['RED', 'BLUE', 'PINK', 'GOLD', 'TEAL', 'GRAY', 'TAN', 'MINT', 'NAVY', 'ROSE'],
    mid: ['PURPLE', 'ORANGE', 'YELLOW', 'SILVER', 'MAROON', 'VIOLET', 'BRONZE', 'COPPER', 'INDIGO'],
    hard: ['TURQUOISE', 'LAVENDER', 'CRIMSON', 'MAGENTA', 'CHARTREUSE', 'VERMILION', 'AQUAMARINE', 'BURGUNDY'],
  },
  {
    name: 'Desert',
    easy: ['SAND', 'DUNE', 'SUN', 'HEAT', 'CAMEL', 'DRY', 'ROCK', 'HAWK', 'MESA', 'WIND'],
    mid: ['CACTUS', 'OASIS', 'LIZARD', 'MIRAGE', 'CANYON', 'COYOTE', 'VULTURE', 'TORTOISE', 'NOMAD'],
    hard: ['TUMBLEWEED', 'ROADRUNNER', 'SANDSTORM', 'ARMADILLO', 'SCORPION', 'SAGEBRUSH', 'JACKRABBIT', 'SIDEWINDER'],
  },
  {
    name: 'Insects',
    easy: ['ANT', 'BEE', 'MOTH', 'GNAT', 'FLEA', 'WASP', 'BUG', 'LOUSE', 'TICK', 'FLY'],
    mid: ['BEETLE', 'CRICKET', 'HORNET', 'LOCUST', 'CICADA', 'TERMITE', 'MANTIS', 'EARWIG', 'APHID'],
    hard: ['BUTTERFLY', 'LADYBUG', 'FIREFLY', 'MOSQUITO', 'BUMBLEBEE', 'CENTIPEDE', 'SILVERFISH', 'STINKBUG'],
  },
  {
    name: 'Birds',
    easy: ['OWL', 'JAY', 'HAWK', 'CROW', 'DOVE', 'WREN', 'EMU', 'KIWI', 'LARK', 'GULL'],
    mid: ['ROBIN', 'EAGLE', 'PARROT', 'PIGEON', 'FALCON', 'TOUCAN', 'MAGPIE', 'CONDOR', 'OSPREY'],
    hard: ['FLAMINGO', 'PELICAN', 'SPARROW', 'PEACOCK', 'CARDINAL', 'ALBATROSS', 'ROADRUNNER', 'BLUEBIRD'],
  },
  {
    name: 'Toys',
    easy: ['TOP', 'KITE', 'DOLL', 'BALL', 'YOYO', 'BLOCK', 'DRUM', 'TRAIN', 'BOAT', 'CARDS'],
    mid: ['PUZZLE', 'ROBOT', 'MARBLE', 'TEDDY', 'RATTLE', 'WAGON', 'SCOOTER', 'PUPPET', 'BUBBLES'],
    hard: ['TRAMPOLINE', 'PINWHEEL', 'DOMINOES', 'SKATEBOARD', 'JIGSAW', 'DOLLHOUSE', 'SLINGSHOT', 'BOOMERANG'],
  },
  {
    name: 'Body',
    easy: ['ARM', 'LEG', 'TOE', 'HAND', 'KNEE', 'NOSE', 'EAR', 'CHIN', 'HEEL', 'NECK'],
    mid: ['ELBOW', 'ANKLE', 'THUMB', 'SHOULDER', 'WRIST', 'MUSCLE', 'TONGUE', 'FINGER', 'CHEEK'],
    hard: ['SKELETON', 'STOMACH', 'EYEBROW', 'FOREHEAD', 'KNUCKLE', 'EYELASH', 'SHINBONE', 'COLLARBONE'],
  },
  {
    name: 'City',
    easy: ['BUS', 'CAR', 'ROAD', 'PARK', 'SHOP', 'CAFE', 'BANK', 'TAXI', 'MALL', 'CURB'],
    mid: ['BRIDGE', 'SUBWAY', 'MUSEUM', 'PLAZA', 'TRAFFIC', 'TOWER', 'MARKET', 'STREET', 'BAKERY'],
    hard: ['SKYSCRAPER', 'SIDEWALK', 'LIBRARY', 'CROSSWALK', 'APARTMENT', 'AVENUE', 'FOUNTAIN', 'STADIUM'],
  },
  {
    name: 'Winter',
    easy: ['ICE', 'SNOW', 'SLED', 'MITT', 'SCARF', 'COLD', 'BOOT', 'COAT', 'SKI', 'HAT'],
    mid: ['IGLOO', 'MITTEN', 'FROST', 'SKIING', 'PARKA', 'COCOA', 'SLEIGH', 'SWEATER', 'FLURRY'],
    hard: ['SNOWFLAKE', 'SNOWMAN', 'ICICLE', 'AVALANCHE', 'FIREPLACE', 'SNOWBOARD', 'TOBOGGAN', 'EARMUFFS'],
  },
  {
    name: 'Jungle',
    easy: ['APE', 'VINE', 'MUD', 'BAT', 'FROG', 'LEAF', 'TREE', 'BOA', 'MOTH', 'RAIN'],
    mid: ['JAGUAR', 'PARROT', 'MONKEY', 'TIGER', 'GORILLA', 'PYTHON', 'SLOTH', 'TAPIR', 'MACAW'],
    hard: ['CHAMELEON', 'ORANGUTAN', 'RAINFOREST', 'WATERFALL', 'ANACONDA', 'LEOPARD', 'CHIMPANZEE', 'TARANTULA'],
  },
  {
    name: 'Fairy Tale',
    easy: ['ELF', 'FAIRY', 'WAND', 'CAPE', 'OGRE', 'TROLL', 'WISH', 'GNOME', 'TOWER', 'SPELL'],
    mid: ['WIZARD', 'DRAGON', 'PRINCE', 'GOBLIN', 'POTION', 'CASTLE', 'PIXIE', 'KNIGHT', 'RIDDLE'],
    hard: ['ENCHANTED', 'SORCERER', 'UNICORN', 'BEANSTALK', 'MERMAID', 'GRIFFIN', 'GODMOTHER', 'PRINCESS'],
  },
  {
    name: 'Harbor',
    easy: ['BOAT', 'SAIL', 'DOCK', 'MAST', 'OAR', 'ROPE', 'BUOY', 'PIER', 'KNOT', 'DECK'],
    mid: ['ANCHOR', 'CAPTAIN', 'CANNON', 'RUDDER', 'FERRY', 'SAILOR', 'CARGO', 'HARBOR', 'SEAGULL'],
    hard: ['LIGHTHOUSE', 'PORTHOLE', 'SAILBOAT', 'TUGBOAT', 'SHIPYARD', 'BOATHOUSE', 'WATERFRONT', 'FISHERMAN'],
  },
  {
    name: 'Road Trip',
    easy: ['MAP', 'GAS', 'CAR', 'VAN', 'MILE', 'ROAD', 'TIRE', 'HORN', 'EXIT', 'SEAT'],
    mid: ['HIGHWAY', 'SNACKS', 'MOTEL', 'TUNNEL', 'DETOUR', 'SCENIC', 'TOLLWAY', 'PLAYLIST', 'DINER'],
    hard: ['ODOMETER', 'BILLBOARD', 'ROUNDABOUT', 'INTERSTATE', 'PASSENGER', 'CAMPERVAN', 'SIGHTSEER', 'ROADSIDE'],
  },
  {
    name: 'School',
    easy: ['PEN', 'DESK', 'BOOK', 'MATH', 'BELL', 'QUIZ', 'TEST', 'GLUE', 'NOTE', 'CLASS'],
    mid: ['PENCIL', 'ERASER', 'TEACHER', 'RECESS', 'LOCKER', 'CRAYON', 'RULER', 'SCIENCE', 'LESSON'],
    hard: ['NOTEBOOK', 'HOMEWORK', 'SCISSORS', 'CHALKBOARD', 'PRINCIPAL', 'CLASSROOM', 'GEOGRAPHY', 'ALPHABET'],
  },
  {
    name: 'Picnic',
    easy: ['JAM', 'TEA', 'HAM', 'PLUM', 'RUG', 'PEAR', 'ROLL', 'CUP', 'ANTS', 'SUN'],
    mid: ['BASKET', 'SANDWICH', 'LEMONADE', 'CHEESE', 'NAPKIN', 'GRAPES', 'COOLER', 'MEADOW', 'PICKLE'],
    hard: ['WATERMELON', 'STRAWBERRY', 'CHECKERED', 'SUNSHINE', 'BLANKET', 'CUCUMBER', 'BLUEBERRY', 'SUNHAT'],
  },
  {
    name: 'Mountains',
    easy: ['PEAK', 'ROCK', 'GOAT', 'SNOW', 'CAVE', 'HILL', 'PASS', 'CLIFF', 'TARN', 'ELK'],
    mid: ['SUMMIT', 'GLACIER', 'BOULDER', 'VALLEY', 'RIDGE', 'CLIMBER', 'CANYON', 'GRANITE', 'MARMOT'],
    hard: ['AVALANCHE', 'ALTITUDE', 'PRECIPICE', 'CREVASSE', 'PLATEAU', 'FOOTHILLS', 'SWITCHBACK', 'ROCKSLIDE'],
  },
  {
    name: 'Treasure',
    easy: ['GEM', 'GOLD', 'MAP', 'KEY', 'CHEST', 'RUBY', 'COIN', 'LOOT', 'RING', 'PEARL'],
    mid: ['PIRATE', 'JEWELS', 'COMPASS', 'SHOVEL', 'ISLAND', 'EMERALD', 'GOBLET', 'LOCKET', 'CROWN'],
    hard: ['DOUBLOON', 'SAPPHIRE', 'TREASURE', 'GALLEON', 'SPYGLASS', 'AMETHYST', 'DIAMONDS', 'SHIPWRECK'],
  },
  {
    name: 'Rainy Day',
    easy: ['NAP', 'BOOK', 'TEA', 'SOUP', 'GAME', 'FORT', 'SOCK', 'CAT', 'BATH', 'NOOK'],
    mid: ['PUDDLE', 'BLANKET', 'PUZZLE', 'PAINTING', 'COCOA', 'PILLOW', 'MOVIE', 'CANDLE', 'BAKING'],
    hard: ['UMBRELLA', 'RAINCOAT', 'GALOSHES', 'BOARDGAME', 'STORYBOOK', 'WINDOWSILL', 'SLIPPERS', 'CROSSWORD'],
  },
];
