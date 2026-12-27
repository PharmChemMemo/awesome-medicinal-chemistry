"""Use the card structure for every rendering, including counterions."""

WATER = {"O", "[OH2]", "[H]O[H]", "[H][O][H]"}


def without_water(smiles):
    """Keep charges, stoichiometry and stereochemistry intact."""
    return ".".join(part for part in smiles.split(".") if part not in WATER) or smiles
