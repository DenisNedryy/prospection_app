

$nom = Read-Host "Nom d'utilisateur"
$motDePasse = Read-Host "Mot de passe" -AsSecureString
$motMagique = Read-Host "MAGIC_WORD" -AsSecureString

$body = @{
    name = $nom
    password = [System.Net.NetworkCredential]::new('', $motDePasse).Password
    magicWord = [System.Net.NetworkCredential]::new('', $motMagique).Password
} | ConvertTo-Json

try {
    Invoke-RestMethod `
        -Uri "http://localhost:2000/api/auth/inscription" `
        -Method Post `
        -ContentType "application/json; charset=utf-8" `
        -Body $body
} finally {
    Remove-Variable body, motDePasse, motMagique
}