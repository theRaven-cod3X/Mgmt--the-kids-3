package main

// The big world's gods as the page calls them (page/names.js), in the chain's order. What somebody signs has to say the
// same name as the button they pressed. The chain itself keeps only the number.
var patronNames = [...]string{"Mokoš", "Devana", "Veles", "Živa", "Bohyňa", "Vodník", "Svarog", "Leší"}

// formationName is how the guards of a camp stand, in the words of the page.
func formationName(chain string) string {
	if chain == "Phalanx" {
		return "Shield wall"
	}
	return chain
}
