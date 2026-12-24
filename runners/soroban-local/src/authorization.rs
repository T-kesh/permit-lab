use ed25519_dalek::{Signer as _, SigningKey};
use sha2::{Digest, Sha256};
use soroban_sdk::{
    contracttype, map, vec,
    xdr::{self, ToXdr, WriteXdr},
    Address, Bytes, BytesN, Env, Map, TryFromVal, Val, Vec,
};

#[contracttype]
#[derive(Clone)]
pub enum Signer {
    External(Address, Bytes),
}

#[contracttype]
struct AuthDigestPreimage {
    account: Address,
    context_rule_ids: Vec<u32>,
    signature_payload: BytesN<32>,
}

#[contracttype]
struct AuthPayload {
    context_rule_ids: Vec<u32>,
    signers: Map<Signer, Bytes>,
}

pub struct Actor {
    key: SigningKey,
    pub signer: Signer,
    pub rule: u32,
}

impl Actor {
    pub fn new(env: &Env, verifier: &Address, rule: u32) -> Self {
        // Deterministic, public fixture material. This host has its own network ID.
        let seed = Sha256::digest(format!("PermitLab isolated local role {rule}"));
        let key = SigningKey::from_bytes(&seed.into());
        let public = Bytes::from_slice(env, key.verifying_key().as_bytes());
        Self {
            key,
            signer: Signer::External(verifier.clone(), public),
            rule,
        }
    }

    pub fn public_key(&self) -> String {
        self.key
            .verifying_key()
            .as_bytes()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect()
    }

    pub fn sign(
        &self,
        env: &Env,
        account: &Address,
        contract: &Address,
        function: &str,
        args: &Vec<Val>,
        nonce: i64,
    ) -> xdr::SorobanAuthorizationEntry {
        let args = args
            .iter()
            .map(|arg| xdr::ScVal::try_from_val(env, &arg).unwrap())
            .collect::<std::vec::Vec<_>>();
        let root_invocation = xdr::SorobanAuthorizedInvocation {
            function: xdr::SorobanAuthorizedFunction::ContractFn(xdr::InvokeContractArgs {
                contract_address: contract.into(),
                function_name: function.try_into().unwrap(),
                args: args.try_into().unwrap(),
            }),
            sub_invocations: Default::default(),
        };
        let signature_expiration_ledger = env.ledger().sequence() + 100;
        let host_preimage = xdr::HashIdPreimage::SorobanAuthorizationWithAddress(
            xdr::HashIdPreimageSorobanAuthorizationWithAddress {
                network_id: xdr::Hash(env.ledger().network_id().to_array()),
                address: account.into(),
                nonce,
                signature_expiration_ledger,
                invocation: root_invocation.clone(),
            },
        );
        let payload =
            Sha256::digest(WriteXdr::to_xdr(&host_preimage, xdr::Limits::none()).unwrap());
        // OpenZeppelin v0.8.0 signs a second preimage binding the selected context rule.
        let ids = vec![env, self.rule];
        let preimage = AuthDigestPreimage {
            account: account.clone(),
            context_rule_ids: ids.clone(),
            signature_payload: BytesN::from_array(env, &payload.into()),
        };
        let digest = env.crypto().sha256(&preimage.to_xdr(env)).to_array();
        let signed = Bytes::from_slice(env, &self.key.sign(&digest).to_bytes());
        let auth = AuthPayload {
            context_rule_ids: ids,
            signers: map![env, (self.signer.clone(), signed)],
        };
        xdr::SorobanAuthorizationEntry {
            credentials: xdr::SorobanCredentials::AddressV2(xdr::SorobanAddressCredentials {
                address: account.into(),
                nonce,
                signature_expiration_ledger,
                signature: auth.try_into().unwrap(),
            }),
            root_invocation,
        }
    }
}
