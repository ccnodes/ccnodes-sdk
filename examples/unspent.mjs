// An address's exact balance, and every unspent output behind it.
//   node examples/unspent.mjs trumpow TUmawuHCB7T57U52H8si1YsCb4k9Lnf6nw
import { CcnodesClient, exactAmount, formatUnits } from "ccnodes";

const [chain = "trumpow", address = "TUmawuHCB7T57U52H8si1YsCb4k9Lnf6nw"] = process.argv.slice(2);
const cc = new CcnodesClient({ appId: "example-unspent" });
const { decimals, ticker } = await cc.chains.resolve(chain);

const { available, chain_stats: stats } = await cc.address(chain, address);
if (available === false) {
  console.log("balance unknown: too much history to summarise");
} else {
  const balance =
    exactAmount(stats.funded_txo_sum, stats.funded_txo_sum_str) - exactAmount(stats.spent_txo_sum, stats.spent_txo_sum_str);
  console.log(`confirmed balance  ${formatUnits(balance, decimals)} ${ticker}`);
}

// Throws rather than return part of the list. It can be a few blocks behind the balance.
const { utxos, totalValue, asOfHeight } = await cc.allAddressUtxos(chain, address);
console.log(`${utxos.length} unspent outputs  ${formatUnits(totalValue, decimals)} ${ticker}  ${asOfHeight === null ? "live" : `at block ${asOfHeight}`}`);
