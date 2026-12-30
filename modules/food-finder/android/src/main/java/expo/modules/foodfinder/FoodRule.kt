package expo.modules.foodfinder

/** Less sure than this that it's food, and it isn't. */
private const val SURE = 0.5f

/** Labels that food photos also get, so scoring above Food doesn't count against a photo. */
private val WITH_FOOD = setOf(
  "Food", "Cuisine", "Meal", "Fast food", "Vegetable", "Fruit", "Bread", "Cake", "Cookie", "Pizza", "Hot dog",
  "Cheeseburger", "Gelato", "Juice", "Coffee", "Lunch", "Supper", "Tableware", "Cutlery", "Cup", "Bento", "Couscous",
  "Pie", "Sushi", "Wine", "Alcohol", "Icing", "Flesh", "Plant", "Saucer", "Cookware and bakeware", "Porcelain", "Menu",
  "Eating", "Thanksgiving", "Flower", "Petal", "Paper", "Pattern", "Metal", "Flowerpot", "Poster", "Dessert", "Ice"
)

/** Whether a photo is mostly of food, not of something else with food in it. */
fun isFood(labels: Map<String, Float>): Boolean {
  val food = labels["Food"] ?: return false
  return food > SURE && labels.none { (label, score) -> label !in WITH_FOOD && score >= food }
}
