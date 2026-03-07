const axios = require("axios");
const FormData = require("form-data");

/**
 * Upload JSON metadata to IPFS via Pinata.
 * Returns the IPFS hash (CID).
 */
const uploadToIPFS = async (data, name = "syntropy-metadata") => {
  try {
    const response = await axios.post(
      "https://api.pinata.cloud/pinning/pinJSONToIPFS",
      {
        pinataContent: data,
        pinataMetadata: {
          name,
          keyvalues: {
            project: "syntropy",
            timestamp: new Date().toISOString(),
          },
        },
        pinataOptions: {
          cidVersion: 1,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.PINATA_JWT}`,
          "Content-Type": "application/json",
        },
        timeout: 10000,
      }
    );

    const hash = response.data.IpfsHash;
    console.log(`📌 IPFS upload success: ${hash}`);
    return {
      success: true,
      hash,
      url: `https://gateway.pinata.cloud/ipfs/${hash}`,
    };
  } catch (err) {
    console.error("IPFS upload error:", err.response?.data || err.message);
    return { success: false, error: err.message };
  }
};

/**
 * Upload transaction proof to IPFS.
 */
const uploadTransactionProof = async (transaction, additionalMeta = {}) => {
  const metadata = {
    protocol: "SYNTROPY",
    version: "1.0",
    type: "transaction_proof",
    transaction: {
      id: transaction.id,
      user_wallet: transaction.user_wallet,
      node_id: transaction.node_id,
      amount: transaction.amount,
      direction: transaction.direction,
      status: transaction.status,
      created_at: transaction.created_at,
      completed_at: transaction.completed_at,
      escrow_id: transaction.escrow_id,
      presence_nonce: transaction.presence_nonce,
    },
    ...additionalMeta,
    anchored_at: new Date().toISOString(),
  };

  return uploadToIPFS(metadata, `syntropy-tx-${transaction.id}`);
};

/**
 * Upload node credential to IPFS.
 */
const uploadNodeCredential = async (node) => {
  const credential = {
    protocol: "SYNTROPY",
    type: "verifiable_credential",
    version: "1.0",
    issuer: "syntropy-backend",
    issued_at: new Date().toISOString(),
    subject: {
      wallet_address: node.wallet_address,
      name: node.name,
      merchant_verified: node.is_verified,
      max_liquidity_limit: node.liquidity,
      stake_amount: node.stake_amount,
      node_type: node.node_type,
      region: "IN",
    },
  };

  return uploadToIPFS(credential, `syntropy-credential-${node.wallet_address}`);
};

module.exports = { uploadToIPFS, uploadTransactionProof, uploadNodeCredential };
