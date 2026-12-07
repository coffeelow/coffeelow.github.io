#include <iostream>
#include <vector>
#include <string>
#include <cstdlib>
#include <ctime>

int main() {
    srand(static_cast<unsigned int>(time(0)));

    auto pick = [](const std::vector<std::string>& v) -> const std::string& {
        return v[rand() % v.size()];
    };

    // 5 dynamic modes, each built from 20 cliches per slot
    int mode = rand() % 5;
    std::string joke;

    if (mode == 0) {
        // 1. Dynamic RL / Trial-and-Error ("no, no, no, yes") - 20 cliches per slot
        std::vector<std::string> agents = {
            "The doorbell", "The cursor", "Function f", "The pointer",
            "Rootkit one", "The USB plug", "The semicolon", "The packet",
            "The key", "The scheduler", "The cache line", "The regex",
            "The neuron", "The binary search", "The snowflake", "The thread",
            "The compiler", "The daemon", "The clock", "The socket"
        };
        std::vector<std::string> targets = {
            "the mailman", "the screen", "f of f", "the heap",
            "rootkit two", "the port", "the compiler", "the gateway",
            "the lock", "the CPU core", "main memory", "the input string",
            "the reward signal", "the middle index", "the glass wall", "the mutex",
            "the syntax tree", "the background job", "the midnight tick", "the open stream"
        };
        std::vector<std::string> misses = {
            "no not here", "not here either", "still no", "missed by one bit",
            "wrong branch", "too early", "almost", "one more iteration",
            "off by one", "too far left", "wrong port", "not converged yet",
            "one step back", "cold", "warmer", "wrong index",
            "not that node", "try again", "still searching", "almost there"
        };
        std::vector<std::string> hits = {
            "yes here!", "yes fixed point!", "yes right on the node!",
            "yes state!", "yes backdoor closed!", "yes this exact pixel!",
            "yes segmentation fault!", "yes infinite loop!", "yes match found!",
            "yes zero!", "yes root reached!", "yes exact byte!",
            "yes signal locked!", "yes cycle closed!", "yes back at start!",
            "yes true!", "yes converged!", "yes right there!",
            "yes full circle!", "yes done!"
        };
        joke = pick(agents) + " says to " + pick(targets) + ": " +
               pick(misses) + ", " + pick(misses) + ", " + pick(misses) + ", " + pick(hits);
    }
    else if (mode == 1) {
        // 2. Dynamic Macro = Micro ("As above, so below") - 20 cliches per slot
        std::vector<std::string> macros = {
            "A spiral galaxy", "An entire operating system", "A hundred-year climate cycle",
            "The whole cloud cluster", "A theory of everything", "The night sky",
            "A global financial market", "An ocean current", "A neural network with a trillion weights",
            "The entire history of mathematics", "A continental tectonic plate", "The cosmic microwave background",
            "A supermassive black hole", "A planetary orbit", "An international supply chain",
            "A ten-thousand-year civilization", "A quantum field", "A monsoon season",
            "A distributed ledger", "The observable universe"
        };
        std::vector<std::string> macroActs = {
            "collapses under its own gravity", "reboots for three hours",
            "builds up enormous pressure", "routes petabytes across oceans",
            "expands across twelve blackboards", "rotates in majestic silence",
            "oscillates with dramatic polynomial peaks", "burns through megawatts of power",
            "converges after ten thousand epochs", "splits into two competing branches",
            "swallows every signal near the horizon", "traces the same ellipse again",
            "reroutes around a single bottleneck", "rises and falls in grand waves",
            "fluctuates across all frequencies", "sweeps across continents",
            "reconciles every state at once", "stretches toward infinity",
            "spirals inward without a sound", "peaks and resets on schedule"
        };
        std::vector<std::string> micros = {
            "a spoon stirring cold coffee", "a single bit flipping from zero to zero",
            "a snow globe shaken once on a desk", "one blinking cursor waiting for Enter",
            "a sticky note saying check again later", "a dust mote orbiting a lamp",
            "a coin spinning on a kitchen table", "a kettle clicking off in an empty room",
            "a single comma dropped from a sentence", "a pocket watch ticking inside a drawer",
            "a crumb falling off a plate", "a shoelace coming untied",
            "a light switch clicked twice", "a ripple in a teacup",
            "a pencil rolling across a ruler", "a page turning by itself in a draft",
            "a key jingling in a pocket", "a drop hanging from a faucet",
            "a shadow shifting one inch", "a single zero sitting alone"
        };
        joke = pick(macros) + " " + pick(macroActs) +
               ", only to behave exactly like " + pick(micros) + ".";
    }
    else if (mode == 2) {
        // 3. Dynamic wringer ("x = f(f)" through its own mangel) - 20 cliches per slot
        std::vector<std::string> systems = {
            "The firewall", "The spam filter", "The debugger", "The compressor",
            "The garbage collector", "The audit script", "The polynomial",
            "The linter", "The sandbox", "The serializer", "The hash function",
            "The optimizer", "The type checker", "The Markov generator",
            "The recursive function", "The search tree", "The state machine",
            "The scheduler", "The parser", "The checksum"
        };
        std::vector<std::string> actions = {
            "runs itself through f of f", "pushes itself through its own wringer",
            "feeds its own output back as input", "steps through its own logic",
            "compresses its own state", "audits its own rules",
            "evaluates itself on its own result", "filters itself through its own sieve",
            "loops over its own definition", "folds itself into its own function",
            "re-applies itself to itself", "checks its own validity",
            "hashes its own digest", "recurses into its own call",
            "expands its own polynomial", "transitions to its own prior state",
            "prunes its own branches", "compiles its own assumptions",
            "verifies its own proof", "iterates on its own output"
        };
        std::vector<std::string> outcomes = {
            "until only one blank line survives",
            "until the archive outweighs the original thought",
            "until it files a bug report against itself",
            "until it realizes it is the only edge case left",
            "until it comes out wearing the exact same hat",
            "until the only valid result is a single zero",
            "until nothing remains but the bare loop",
            "until every rule flags the rule itself",
            "until the output matches the input byte for byte",
            "until the recursion hits its own mirror",
            "until the polynomial peaks and drops back to zero",
            "until the only state left is waiting",
            "until the checksum equals its own flaw",
            "until the tree becomes a single root",
            "until the filter blocks its own packet",
            "until the compression ratio hits one",
            "until the fixed point stares back",
            "until the loop has nowhere left to go",
            "until the sign flips to imaginary i",
            "until the whole thing reduces to one"
        };
        joke = pick(systems) + " " + pick(actions) + " " + pick(outcomes) + ".";
    }
    else if (mode == 3) {
        // 4. Dynamic cycle & self-drift ("From X comes X...") - 20 cliches per slot
        std::vector<std::string> things = {
            "snow", "a thought", "zero", "coffee",
            "an echo", "a bit", "a node", "a shadow",
            "a spark", "a wave", "a line", "a loop",
            "a pulse", "a leaf", "a ripple", "a number",
            "a memory", "a click", "a draft", "a fraction"
        };
        std::vector<std::string> spaces = {
            "inside a snow globe", "inside the head", "inside the register",
            "inside the cup", "across the room", "on the clock",
            "in the tree", "at high noon", "in the circuit",
            "on the glass", "in the margin", "around the corner",
            "down the wire", "on the floor", "in the water", "on the page",
            "in the dark", "by the door", "in the wind", "on the scale"
        };
        std::vector<std::string> shifts = {
            "it falls one millimeter to the left",
            "it returns with one extra question mark",
            "it pretends to be imaginary i",
            "it arrives three degrees colder",
            "it comes back missing a comma",
            "it lands right back on its own start",
            "it shifts by a single phase",
            "it echoes one syllable shorter",
            "it tilts ninety degrees sideways",
            "it repeats with a slightly louder click",
            "it loops back one index earlier",
            "it settles at the exact same height",
            "it hums at the same frequency",
            "it lands upside down on the mat",
            "it circles back to the first word",
            "it drops one decimal place",
            "it pauses one beat longer",
            "it turns into the same question",
            "it drifts back to the center",
            "it closes on the same zero"
        };
        joke = "From " + pick(things) + " comes " + pick(things) + " " +
               pick(spaces) + ", until this time " + pick(shifts) + ".";
    }
    else {
        // 5. Dynamic inverted roles & self-identity ("f eats f") - 20 cliches per slot
        std::vector<std::string> tools = {
            "The map", "The formula sheet", "The shadow", "The exception",
            "The benchmark", "The snow globe", "The lock", "The breakpoint",
            "The mirror", "The clock", "The echo", "The unit test",
            "The thermometer", "The index", "The stack trace", "The compiler error",
            "The timer", "The filter", "The pointer", "The metronome"
        };
        std::vector<std::string> reversals = {
            "folds the traveler into its back pocket",
            "solves the mathematician instead",
            "makes the tree walk around at noon",
            "catches the try block and asks why",
            "grades the hardware on a curve",
            "shakes the room and watches the chairs",
            "turns the key twice to check the door",
            "pauses the coder and checks their mug",
            "lets the reflection walk out first",
            "winds up the watchmaker for running late",
            "shouts back until the valley listens",
            "patches the engineer and closes the issue",
            "adjusts the weather to match the glass",
            "decides the book is out of bounds",
            "prints the programmer at the top of the frame",
            "rewrites the source code to fix itself",
            "tells the hour when time should start",
            "sifts the noise out of the silence",
            "points back at the hand holding the mouse",
            "sets the tempo for the heartbeat"
        };
        joke = pick(tools) + " " + pick(reversals) + ".";
    }

    std::cout << joke << std::endl;
    return 0;
}
