const { ethers } = require("ethers");

const wallet = ethers.Wallet.createRandom();
const nonce = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
const nonceWith0x = "0x" + nonce;

async function test() {
  const sigBytes = await wallet.signMessage(ethers.getBytes(nonceWith0x));
  const sigString = await wallet.signMessage(nonce);
  
  console.log("Verify string with nonce:", ethers.verifyMessage(nonce, sigString) === wallet.address);
  console.log("Verify string with nonceWith0x:", ethers.verifyMessage(nonceWith0x, sigString) === wallet.address); 
  
  console.log("Verify bytes with ethers.getBytes:", ethers.verifyMessage(ethers.getBytes(nonceWith0x), sigBytes) === wallet.address);
  console.log("Verify bytes with 0x string:", ethers.verifyMessage(nonceWith0x, sigBytes) === wallet.address); 
}
test();
