const testChat = async () => {
  const url = 'http://localhost:8000/api/chat';
  const payload = {
    message: "Ahmed Raza kab peda hua?"
  };

  try {
    console.log(`Sending POST request to ${url}...`);
    console.log(`Payload: ${JSON.stringify(payload, null, 2)}\n`);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    console.log("Response Status:", response.status);
    console.log("Response Body:", JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Error testing API:", error.message);
  }
};

testChat();
