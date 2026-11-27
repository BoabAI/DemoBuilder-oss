const { GoogleGenAI } = require("@google/genai");

// Use the key from your .env
const apiKey = process.env.GOOGLE_API_KEY;

if (!apiKey) {
    console.error("GOOGLE_API_KEY not found in environment. Make sure to run with: export GOOGLE_API_KEY=... node list-models.js");
    process.exit(1);
}

const genai = new GoogleGenAI({ apiKey });

async function listModels() {
    try {
        console.log("Fetching available models from Google AI...");
        const response = await genai.models.list();
        
        console.log("\n--- GEMINI MODELS (Potentially Video Capable) ---");
        
        // Use for await loop as per SDK docs for paginated responses
        for await (const model of response) {
            if (model.name.includes("gemini")) {
                const isFlash = model.name.includes("flash");
                const isPro = model.name.includes("pro");
                
                let type = "Standard";
                if (isFlash) type = "Flash (Fast/Cost-effective)";
                if (isPro) type = "Pro (High Reasoning)";
                
                console.log(`\nName: \x1b[36m${model.name.replace('models/', '')}\x1b[0m`);
                console.log(`Display: ${model.displayName}`);
                console.log(`Description: ${model.description || "No description available"}`);
                
                // Heuristic check for multimodal
                if (model.description.toLowerCase().includes("multimodal") || 
                    model.name.includes("1.5") || 
                    model.name.includes("2.0") ||
                    model.name.includes("3")) {
                     console.log(`\x1b[32m✓ Likely Video/Multimodal Support\x1b[0m`);
                }
            }
        }
        
    } catch (error) {
        console.error("Error listing models:", error);
    }
}

listModels();
