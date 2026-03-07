const { Client } = require("pg");

const urlWithBrackets = "postgresql://postgres.mkxtvnmmqtbgcexpjpxd:[SUSHOVAN_GHOSH_1908]@aws-1-ap-northeast-2.pooler.supabase.com:6543/postgres";
const urlWithoutBrackets = "postgresql://postgres.mkxtvnmmqtbgcexpjpxd:SUSHOVAN_GHOSH_1908@aws-1-ap-northeast-2.pooler.supabase.com:6543/postgres";

async function testConnection(url, name) {
    const client = new Client({ connectionString: url });
    try {
        await client.connect();
        console.log(`✅ Connection SUCCESS with ${name}`);
        await client.end();
        return true;
    } catch (err) {
        console.error(`❌ Connection FAILED with ${name}: ${err.message}`);
        return false;
    }
}

async function main() {
    console.log("Testing without brackets...");
    const successWithout = await testConnection(urlWithoutBrackets, "without brackets");

    if (!successWithout) {
        console.log("Testing with URL encoding...");
        const urlURLEncoded = "postgresql://postgres.mkxtvnmmqtbgcexpjpxd:%5BSUSHOVAN_GHOSH_1908%5D@aws-1-ap-northeast-2.pooler.supabase.com:6543/postgres";
        await testConnection(urlURLEncoded, "URL encoded brackets");
    }
}

main();
